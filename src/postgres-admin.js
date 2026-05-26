const { Pool } = require("pg");
const crypto = require("crypto");

const SESSION_COOKIE = "pgadmin_session";
const sessions = new Map();

function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const separatorIndex = part.indexOf("=");
      if (separatorIndex === -1) {
        return acc;
      }

      const key = decodeURIComponent(part.slice(0, separatorIndex));
      const value = decodeURIComponent(part.slice(separatorIndex + 1));
      acc[key] = value;
      return acc;
    }, {});
}

function getSessionToken(request) {
  const cookies = parseCookies(request.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

function setSessionCookie(response, token) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800`
  );
}

function clearSessionCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, "\"\"")}"`;
}

function getPoolFromRequest(request) {
  const token = getSessionToken(request);

  if (!token || !sessions.has(token)) {
    const error = new Error("Session Postgres belum aktif.");
    error.statusCode = 401;
    throw error;
  }

  return sessions.get(token);
}

async function createSession(config) {
  const pool = new Pool({
    host: config.host,
    port: Number(config.port) || 5432,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000
  });

  const overviewQuery = `
    SELECT
      current_database() AS database_name,
      current_user AS current_user,
      version() AS version
  `;

  try {
    const overviewResult = await pool.query(overviewQuery);
    const token = crypto.randomUUID();
    const session = {
      token,
      pool,
      profile: {
        host: config.host,
        port: Number(config.port) || 5432,
        database: config.database,
        user: config.user,
        ssl: Boolean(config.ssl)
      },
      overview: overviewResult.rows[0]
    };

    sessions.set(token, session);
    return session;
  } catch (error) {
    await pool.end().catch(() => {});
    throw error;
  }
}

async function destroySession(token) {
  if (!token || !sessions.has(token)) {
    return;
  }

  const session = sessions.get(token);
  sessions.delete(token);
  await session.pool.end().catch(() => {});
}

async function getOverview(session) {
  const [statsResult, databasesResult] = await Promise.all([
    session.pool.query(`
      SELECT
        COUNT(*) FILTER (
          WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
            AND table_type = 'BASE TABLE'
        )::int AS user_tables,
        COUNT(*) FILTER (WHERE table_type = 'VIEW' AND table_schema NOT IN ('pg_catalog', 'information_schema'))::int AS views
      FROM information_schema.tables
    `),
    session.pool.query(`
      SELECT datname
      FROM pg_database
      WHERE datistemplate = false
      ORDER BY datname
    `)
  ]);

  return {
    ...session.overview,
    stats: statsResult.rows[0],
    databases: databasesResult.rows.map((row) => row.datname)
  };
}

async function getNavigation(session) {
  const result = await session.pool.query(`
    SELECT
      n.nspname AS schema_name,
      c.relname AS table_name,
      CASE c.relkind
        WHEN 'r' THEN 'table'
        WHEN 'p' THEN 'partitioned table'
        WHEN 'v' THEN 'view'
        WHEN 'm' THEN 'materialized view'
        ELSE c.relkind::text
      END AS relation_type
    FROM pg_class c
    INNER JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p', 'v', 'm')
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_toast%'
    ORDER BY n.nspname, c.relname
  `);

  const schemas = new Map();

  for (const row of result.rows) {
    if (!schemas.has(row.schema_name)) {
      schemas.set(row.schema_name, []);
    }

    schemas.get(row.schema_name).push({
      name: row.table_name,
      type: row.relation_type
    });
  }

  return Array.from(schemas.entries()).map(([schema, tables]) => ({
    schema,
    tables
  }));
}

async function getTableStructure(session, schema, table) {
  const [columnsResult, indexesResult, constraintsResult] = await Promise.all([
    session.pool.query(
      `
        SELECT
          column_name,
          data_type,
          udt_name,
          is_nullable,
          column_default
        FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2
        ORDER BY ordinal_position
      `,
      [schema, table]
    ),
    session.pool.query(
      `
        SELECT
          indexname,
          indexdef
        FROM pg_indexes
        WHERE schemaname = $1 AND tablename = $2
        ORDER BY indexname
      `,
      [schema, table]
    ),
    session.pool.query(
      `
        SELECT
          tc.constraint_name,
          tc.constraint_type,
          string_agg(kcu.column_name, ', ' ORDER BY kcu.ordinal_position) AS columns
        FROM information_schema.table_constraints tc
        LEFT JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
         AND tc.table_name = kcu.table_name
        WHERE tc.table_schema = $1 AND tc.table_name = $2
        GROUP BY tc.constraint_name, tc.constraint_type
        ORDER BY tc.constraint_type, tc.constraint_name
      `,
      [schema, table]
    )
  ]);

  return {
    columns: columnsResult.rows,
    indexes: indexesResult.rows,
    constraints: constraintsResult.rows
  };
}

async function getPrimaryKeyColumns(session, schema, table) {
  const result = await session.pool.query(
    `
      SELECT a.attname AS column_name
      FROM pg_index i
      INNER JOIN pg_class c ON c.oid = i.indrelid
      INNER JOIN pg_namespace n ON n.oid = c.relnamespace
      INNER JOIN unnest(i.indkey) WITH ORDINALITY AS key(attnum, order_index) ON true
      INNER JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = key.attnum
      WHERE i.indisprimary = true
        AND n.nspname = $1
        AND c.relname = $2
      ORDER BY key.order_index
    `,
    [schema, table]
  );

  return result.rows.map((row) => row.column_name);
}

async function getTableRows(session, schema, table, options) {
  const limit = Math.min(Math.max(Number(options.limit) || 25, 1), 200);
  const offset = Math.max(Number(options.offset) || 0, 0);
  const sort = options.sort || null;
  const order = String(options.order || "asc").toLowerCase() === "desc" ? "DESC" : "ASC";
  const quotedTable = `${quoteIdentifier(schema)}.${quoteIdentifier(table)}`;

  const columnsResult = await session.pool.query(
    `
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2
      ORDER BY ordinal_position
    `,
    [schema, table]
  );

  const columns = columnsResult.rows.map((row) => row.column_name);

  if (columns.length === 0) {
    return {
      columns: [],
      rows: [],
      totalRows: 0,
      limit,
      offset,
      primaryKey: []
    };
  }

  let orderByClause = "";
  if (sort && columns.includes(sort)) {
    orderByClause = ` ORDER BY ${quoteIdentifier(sort)} ${order}`;
  }

  const query = `SELECT * FROM ${quotedTable}${orderByClause} LIMIT $1 OFFSET $2`;
  const totalQuery = `SELECT COUNT(*)::int AS total_rows FROM ${quotedTable}`;

  const [rowsResult, totalResult, primaryKey] = await Promise.all([
    session.pool.query(query, [limit, offset]),
    session.pool.query(totalQuery),
    getPrimaryKeyColumns(session, schema, table)
  ]);

  return {
    columns,
    rows: rowsResult.rows,
    totalRows: totalResult.rows[0]?.total_rows || 0,
    limit,
    offset,
    primaryKey
  };
}

async function deleteTableRow(session, schema, table, keys) {
  const primaryKeyColumns = await getPrimaryKeyColumns(session, schema, table);

  if (primaryKeyColumns.length === 0) {
    const error = new Error("Table ini tidak memiliki primary key, jadi delete aman tidak disediakan.");
    error.statusCode = 400;
    throw error;
  }

  const missingColumns = primaryKeyColumns.filter((column) => !(column in keys));
  if (missingColumns.length > 0) {
    const error = new Error(`Primary key tidak lengkap: ${missingColumns.join(", ")}`);
    error.statusCode = 400;
    throw error;
  }

  const quotedTable = `${quoteIdentifier(schema)}.${quoteIdentifier(table)}`;
  const predicates = primaryKeyColumns.map(
    (column, index) => `${quoteIdentifier(column)} = $${index + 1}`
  );
  const values = primaryKeyColumns.map((column) => keys[column]);
  const query = `DELETE FROM ${quotedTable} WHERE ${predicates.join(" AND ")}`;

  const result = await session.pool.query(query, values);
  return {
    deletedRows: result.rowCount,
    primaryKey: primaryKeyColumns
  };
}

async function executeSql(session, sql) {
  const trimmed = String(sql || "").trim();
  if (!trimmed) {
    const error = new Error("SQL tidak boleh kosong.");
    error.statusCode = 400;
    throw error;
  }

  const result = await session.pool.query(trimmed);
  return {
    command: result.command,
    rowCount: result.rowCount,
    fields: result.fields.map((field) => field.name),
    rows: result.rows
  };
}

module.exports = {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  deleteTableRow,
  destroySession,
  executeSql,
  getNavigation,
  getOverview,
  getPoolFromRequest,
  getSessionToken,
  getTableRows,
  getTableStructure,
  setSessionCookie
};
