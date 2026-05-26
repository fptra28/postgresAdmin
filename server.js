const express = require("express");
const fs = require("fs");
const path = require("path");
const {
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
} = require("./src/postgres-admin");

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^"(.*)"$/, "$1");

    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    app: "postgres-admin-lite"
  });
});

app.get(
  "/api/session",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    const overview = await getOverview(session);
    response.json({
      connected: true,
      profile: session.profile,
      overview
    });
  })
);

app.post(
  "/api/session/connect",
  asyncHandler(async (request, response) => {
    const existingToken = getSessionToken(request);
    if (existingToken) {
      await destroySession(existingToken);
    }

    const config = request.body || {};
    const requiredFields = ["host", "port", "database", "user"];
    const missingField = requiredFields.find((field) => !String(config[field] || "").trim());

    if (missingField) {
      return response.status(400).json({
        error: `Field ${missingField} wajib diisi.`
      });
    }

    const session = await createSession(config);
    setSessionCookie(response, session.token);
    response.json({
      connected: true,
      profile: session.profile,
      overview: await getOverview(session)
    });
  })
);

app.post(
  "/api/session/disconnect",
  asyncHandler(async (request, response) => {
    const token = getSessionToken(request);
    await destroySession(token);
    clearSessionCookie(response);
    response.json({
      connected: false
    });
  })
);

app.get(
  "/api/navigation",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    response.json({
      schemas: await getNavigation(session)
    });
  })
);

app.get(
  "/api/table/:schema/:table/structure",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    const { schema, table } = request.params;
    response.json(await getTableStructure(session, schema, table));
  })
);

app.get(
  "/api/table/:schema/:table/rows",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    const { schema, table } = request.params;
    response.json(await getTableRows(session, schema, table, request.query));
  })
);

app.delete(
  "/api/table/:schema/:table/rows",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    const { schema, table } = request.params;
    response.json(await deleteTableRow(session, schema, table, request.body?.keys || {}));
  })
);

app.post(
  "/api/query",
  asyncHandler(async (request, response) => {
    const session = getPoolFromRequest(request);
    response.json(await executeSql(session, request.body?.sql));
  })
);

app.use((error, _request, response, _next) => {
  const statusCode = error.statusCode || 500;
  response.status(statusCode).json({
    error: error.message || "Terjadi error yang tidak diketahui."
  });
});

const server = app.listen(port, () => {
  console.log(`Postgres Admin Lite berjalan di http://localhost:${port}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} sedang dipakai proses lain. Ganti PORT di file .env atau hentikan proses yang lama.`);
    return;
  }

  console.error(error);
});
