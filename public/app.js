const state = {
  session: null,
  navigation: [],
  activeTable: null,
  activeMode: "browse",
  tableRows: null,
  tableStructure: null
};

const elements = {
  connectDialog: document.querySelector("#connectDialog"),
  connectForm: document.querySelector("#connectForm"),
  retrySessionButton: document.querySelector("#retrySessionButton"),
  disconnectButton: document.querySelector("#disconnectButton"),
  refreshNavButton: document.querySelector("#refreshNavButton"),
  navigation: document.querySelector("#navigation"),
  connectionSummary: document.querySelector("#connectionSummary"),
  statDatabase: document.querySelector("#statDatabase"),
  statUser: document.querySelector("#statUser"),
  statTables: document.querySelector("#statTables"),
  statViews: document.querySelector("#statViews"),
  runQueryButton: document.querySelector("#runQueryButton"),
  sqlEditor: document.querySelector("#sqlEditor"),
  queryMeta: document.querySelector("#queryMeta"),
  queryResults: document.querySelector("#queryResults"),
  activeTableTitle: document.querySelector("#activeTableTitle"),
  tableActions: document.querySelector("#tableActions"),
  tableDetails: document.querySelector("#tableDetails"),
  browseButton: document.querySelector("#browseButton"),
  structureButton: document.querySelector("#structureButton"),
  limitSelect: document.querySelector("#limitSelect"),
  prevPageButton: document.querySelector("#prevPageButton"),
  nextPageButton: document.querySelector("#nextPageButton"),
  pageMeta: document.querySelector("#pageMeta"),
  toast: document.querySelector("#toast")
};

const classes = {
  emptyState:
    "mt-4 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-7 text-sm leading-6 text-slate-400",
  navTree: "mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-1",
  navEmpty:
    "mt-4 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-7 text-sm leading-6 text-slate-400",
  schemaGroup: "rounded-3xl border border-white/10 bg-white/[0.03] p-4",
  navButtonBase:
    "mt-2 w-full rounded-2xl border px-4 py-3 text-left transition hover:-translate-y-0.5",
  navButtonActive: "border-emerald-400/30 bg-emerald-400/15 text-slate-50",
  navButtonIdle: "border-transparent bg-white/5 text-slate-100 hover:bg-white/10",
  summaryCard: "rounded-2xl border border-white/10 bg-white/[0.03] p-4",
  summaryTerm: "mb-1 text-sm text-slate-400",
  summaryValue: "font-medium text-slate-100",
  tablePanelWrap: "space-y-4",
  tableWrap: "mt-4 overflow-hidden rounded-3xl border border-white/10 bg-slate-950/40",
  table:
    "min-w-full text-left text-sm text-slate-200",
  tableHead:
    "hidden md:table-header-group bg-white/[0.04] text-xs uppercase tracking-[0.18em] text-slate-400",
  tableHeadCell: "px-4 py-3 font-medium",
  tableBody: "grid gap-3 p-3 md:table-row-group md:p-0",
  tableRow:
    "block rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:table-row md:rounded-none md:border-0 md:bg-transparent md:p-0",
  tableCell:
    "grid gap-1 border-b border-white/10 py-3 last:border-b-0 md:table-cell md:px-4 md:py-3",
  mobileLabel:
    "text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 md:hidden",
  pill:
    "inline-flex items-center rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-medium text-emerald-300",
  readOnlyPill:
    "inline-flex items-center rounded-full bg-slate-700/40 px-3 py-1 text-xs font-medium text-slate-300",
  dangerButton:
    "w-full rounded-full border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-400/15 md:w-auto",
  structureSection: "space-y-3",
  structureSectionGap: "mt-5",
  sectionTitle: "font-display text-lg font-semibold text-slate-50",
  muted: "text-sm text-slate-400",
  hidden: "hidden"
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request gagal.");
  }

  return payload;
}

function showToast(message, type = "info") {
  elements.toast.textContent = message;
  elements.toast.classList.remove(classes.hidden);
  elements.toast.style.borderColor =
    type === "error" ? "rgba(255, 122, 144, 0.36)" : "rgba(70, 211, 168, 0.3)";
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    elements.toast.classList.add(classes.hidden);
  }, 2600);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatValue(value) {
  if (value === null) {
    return '<span class="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">NULL</span>';
  }

  if (typeof value === "object") {
    return `<pre class="overflow-x-auto whitespace-pre-wrap break-words rounded-2xl bg-slate-950/60 p-3 text-xs text-warning">${escapeHtml(JSON.stringify(value, null, 2))}</pre>`;
  }

  return escapeHtml(value);
}

function renderSummary() {
  if (!state.session) {
    elements.connectionSummary.innerHTML = `
      <div class="${classes.summaryCard}">
        <dt class="${classes.summaryTerm}">Status</dt>
        <dd class="${classes.summaryValue}">Belum terkoneksi</dd>
      </div>
    `;
    elements.statDatabase.textContent = "-";
    elements.statUser.textContent = "-";
    elements.statTables.textContent = "-";
    elements.statViews.textContent = "-";
    return;
  }

  const { profile, overview } = state.session;
  elements.connectionSummary.innerHTML = `
    <div class="${classes.summaryCard}">
      <dt class="${classes.summaryTerm}">Status</dt>
      <dd class="${classes.summaryValue}">Terkoneksi ke ${escapeHtml(profile.host)}:${escapeHtml(profile.port)}</dd>
    </div>
    <div class="${classes.summaryCard}">
      <dt class="${classes.summaryTerm}">Database</dt>
      <dd class="${classes.summaryValue}">${escapeHtml(profile.database)}</dd>
    </div>
    <div class="${classes.summaryCard}">
      <dt class="${classes.summaryTerm}">User</dt>
      <dd class="${classes.summaryValue}">${escapeHtml(profile.user)}</dd>
    </div>
    <div class="${classes.summaryCard}">
      <dt class="${classes.summaryTerm}">Versi</dt>
      <dd class="${classes.summaryValue}">${escapeHtml(overview.version)}</dd>
    </div>
  `;

  elements.statDatabase.textContent = overview.database_name;
  elements.statUser.textContent = overview.current_user;
  elements.statTables.textContent = overview.stats.user_tables;
  elements.statViews.textContent = overview.stats.views;
}

function renderNavigation() {
  if (!state.navigation.length) {
    elements.navigation.className = classes.navEmpty;
    elements.navigation.textContent = "Tidak ada schema user yang ditemukan.";
    return;
  }

  elements.navigation.className = classes.navTree;
  elements.navigation.innerHTML = state.navigation
    .map(
      (group) => `
        <section class="${classes.schemaGroup}">
          <h4 class="font-display text-base font-semibold text-slate-50">${escapeHtml(group.schema)}</h4>
          ${group.tables
          .map((table) => {
            const isActive =
              state.activeTable &&
              state.activeTable.schema === group.schema &&
              state.activeTable.table === table.name;

            return `
                <button
                  type="button"
                  class="${classes.navButtonBase} ${isActive ? classes.navButtonActive : classes.navButtonIdle}"
                  data-schema="${escapeHtml(group.schema)}"
                  data-table="${escapeHtml(table.name)}"
                >
                  <span class="block font-medium text-slate-100 line-clamp-1 w-full">${escapeHtml(table.name)}</span>
                  <small class="mt-1 block text-xs uppercase tracking-[0.18em] text-slate-400">${escapeHtml(table.type)}</small>
                </button>
              `;
          })
          .join("")}
        </section>
      `
    )
    .join("");
}

function renderQueryResults(payload) {
  elements.queryMeta.textContent = `${payload.command} | ${payload.rowCount ?? 0} row(s)`;

  if (!payload.fields.length) {
    elements.queryResults.className = classes.emptyState;
    elements.queryResults.textContent = "Query berhasil dijalankan, tetapi tidak mengembalikan data.";
    return;
  }

  elements.queryResults.className = classes.tableWrap;
  elements.queryResults.innerHTML = buildTable(payload.fields, payload.rows);
}

function buildTable(columns, rows, options = {}) {
  const actionHeader = options.includeActions
    ? `<th class="${classes.tableHeadCell}">Aksi</th>`
    : "";
  const header = columns
    .map((column) => `<th class="${classes.tableHeadCell}">${escapeHtml(column)}</th>`)
    .join("");

  const body = rows
    .map((row, rowIndex) => {
      const cells = columns
        .map(
          (column) =>
            `<td class="${classes.tableCell}">
              <span class="${classes.mobileLabel}">${escapeHtml(column)}</span>
              <div class="break-words">${formatValue(row[column])}</div>
            </td>`
        )
        .join("");

      let actionCell = "";
      if (options.includeActions) {
        actionCell = `
          <td class="${classes.tableCell}">
            <span class="${classes.mobileLabel}">Aksi</span>
            <button type="button" class="danger-button ${classes.dangerButton}" data-row-index="${rowIndex}">
              Delete
            </button>
          </td>
        `;
      }

      return `<tr class="${classes.tableRow}">${cells}${actionCell}</tr>`;
    })
    .join("");

  return `
    <table class="${classes.table}">
      <thead class="${classes.tableHead}">
        <tr>${header}${actionHeader}</tr>
      </thead>
      <tbody class="${classes.tableBody}">${body}</tbody>
    </table>
  `;
}

function renderTableRows() {
  if (!state.tableRows || !state.activeTable) {
    elements.tableDetails.className = classes.emptyState;
    elements.tableDetails.textContent = "Belum ada data tabel untuk ditampilkan.";
    return;
  }

  const { columns, rows, totalRows, limit, offset, primaryKey } = state.tableRows;
  const includeActions = primaryKey.length > 0;
  elements.tableActions.classList.remove(classes.hidden);
  if (totalRows === 0) {
    elements.pageMeta.textContent = "0 dari 0";
  } else {
    elements.pageMeta.textContent = `${offset + 1}-${Math.min(offset + rows.length, totalRows)} dari ${totalRows}`;
  }

  if (!columns.length) {
    elements.tableDetails.className = classes.emptyState;
    elements.tableDetails.textContent = "Tabel ini tidak memiliki kolom yang bisa dibaca.";
    return;
  }

  const badge = includeActions
    ? `<span class="${classes.pill}">Primary key: ${escapeHtml(primaryKey.join(", "))}</span>`
    : `<span class="${classes.readOnlyPill}">Read only browse</span>`;

  elements.tableDetails.className = classes.tablePanelWrap;
  elements.tableDetails.innerHTML = `
    <div>${badge}</div>
    <div class="${classes.tableWrap}">
      ${buildTable(columns, rows, { includeActions })}
    </div>
  `;

  elements.prevPageButton.disabled = offset === 0;
  elements.nextPageButton.disabled = offset + limit >= totalRows;
}

function renderTableStructure() {
  if (!state.tableStructure || !state.activeTable) {
    elements.tableDetails.className = classes.emptyState;
    elements.tableDetails.textContent = "Struktur tabel belum dimuat.";
    return;
  }

  elements.tableActions.classList.add(classes.hidden);
  const { columns, indexes, constraints } = state.tableStructure;

  const sections = [
    {
      title: "Columns",
      columns: ["column_name", "data_type", "udt_name", "is_nullable", "column_default"],
      rows: columns
    },
    {
      title: "Indexes",
      columns: ["indexname", "indexdef"],
      rows: indexes
    },
    {
      title: "Constraints",
      columns: ["constraint_name", "constraint_type", "columns"],
      rows: constraints
    }
  ];

  elements.tableDetails.className = "space-y-5";
  elements.tableDetails.innerHTML = sections
    .map((section, index) => {
      const content = section.rows.length
        ? `<div class="${classes.tableWrap}">${buildTable(section.columns, section.rows)}</div>`
        : `<div class="${classes.emptyState.replace("mt-4 ", "")}">Tidak ada data ${section.title.toLowerCase()}.</div>`;

      return `
        <section class="${classes.structureSection} ${index > 0 ? classes.structureSectionGap : ""}">
          <div class="flex items-center justify-between">
            <h4 class="${classes.sectionTitle}">${section.title}</h4>
          </div>
          ${content}
        </section>
      `;
    })
    .join("");
}

async function refreshSession() {
  const payload = await api("/api/session");
  state.session = payload;
  renderSummary();
}

async function refreshNavigation() {
  const payload = await api("/api/navigation");
  state.navigation = payload.schemas;
  renderNavigation();
}

async function loadTable(mode = state.activeMode, offset = 0) {
  if (!state.activeTable) {
    return;
  }

  state.activeMode = mode;
  elements.activeTableTitle.textContent = `${state.activeTable.schema}.${state.activeTable.table}`;

  if (mode === "browse") {
    const limit = Number(elements.limitSelect.value);
    const payload = await api(
      `/api/table/${encodeURIComponent(state.activeTable.schema)}/${encodeURIComponent(
        state.activeTable.table
      )}/rows?limit=${limit}&offset=${offset}`
    );
    state.tableRows = payload;
    renderTableRows();
    return;
  }

  const payload = await api(
    `/api/table/${encodeURIComponent(state.activeTable.schema)}/${encodeURIComponent(
      state.activeTable.table
    )}/structure`
  );
  state.tableStructure = payload;
  renderTableStructure();
}

async function connect(formData) {
  const payload = await api("/api/session/connect", {
    method: "POST",
    body: JSON.stringify({
      host: formData.get("host"),
      port: formData.get("port"),
      database: formData.get("database"),
      user: formData.get("user"),
      password: formData.get("password"),
      ssl: formData.get("ssl") === "on"
    })
  });

  state.session = payload;
  state.activeTable = null;
  state.tableRows = null;
  state.tableStructure = null;
  renderSummary();
  await refreshNavigation();
  elements.connectDialog.close();
  showToast("Koneksi PostgreSQL berhasil.");
}

async function disconnect() {
  await api("/api/session/disconnect", { method: "POST" });
  state.session = null;
  state.navigation = [];
  state.activeTable = null;
  state.tableRows = null;
  state.tableStructure = null;
  renderSummary();
  renderNavigation();
  elements.activeTableTitle.textContent = "Belum ada tabel dipilih";
  elements.tableActions.classList.add(classes.hidden);
  elements.tableDetails.className = classes.emptyState;
  elements.tableDetails.textContent = "Session diputus. Hubungkan ulang untuk lanjut.";
  elements.queryResults.className = classes.emptyState;
  elements.queryResults.textContent = "Hasil query akan muncul di sini.";
  elements.queryMeta.textContent = "Jalankan query setelah koneksi berhasil.";
  elements.connectDialog.showModal();
}

async function runQuery() {
  const sql = elements.sqlEditor.value.trim();
  const payload = await api("/api/query", {
    method: "POST",
    body: JSON.stringify({ sql })
  });

  renderQueryResults(payload);
  showToast("Query berhasil dijalankan.");
  if (state.activeTable && /^(insert|update|delete|truncate|alter|drop|create)/i.test(sql)) {
    await refreshNavigation();
    if (state.activeMode === "browse") {
      await loadTable("browse", state.tableRows?.offset || 0);
    } else if (state.activeMode === "structure") {
      await loadTable("structure");
    }
  }
}

async function deleteRow(rowIndex) {
  const primaryKey = state.tableRows?.primaryKey || [];
  if (!primaryKey.length) {
    showToast("Primary key tidak tersedia untuk delete.", "error");
    return;
  }

  const row = state.tableRows.rows[rowIndex];
  const keys = Object.fromEntries(primaryKey.map((column) => [column, row[column]]));
  await api(
    `/api/table/${encodeURIComponent(state.activeTable.schema)}/${encodeURIComponent(
      state.activeTable.table
    )}/rows`,
    {
      method: "DELETE",
      body: JSON.stringify({ keys })
    }
  );
  showToast("Row berhasil dihapus.");
  await loadTable("browse", state.tableRows.offset);
}

function bindEvents() {
  elements.connectForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = event.submitter;
    submitButton.disabled = true;

    try {
      await connect(new FormData(elements.connectForm));
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      submitButton.disabled = false;
    }
  });

  elements.retrySessionButton.addEventListener("click", async () => {
    try {
      await refreshSession();
      await refreshNavigation();
      elements.connectDialog.close();
      showToast("Session aktif ditemukan.");
    } catch (_error) {
      showToast("Belum ada session aktif.", "error");
    }
  });

  elements.disconnectButton.addEventListener("click", async () => {
    try {
      await disconnect();
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.refreshNavButton.addEventListener("click", async () => {
    try {
      await refreshNavigation();
      showToast("Navigasi diperbarui.");
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.runQueryButton.addEventListener("click", async () => {
    try {
      await runQuery();
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.navigation.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-schema][data-table]");
    if (!button) {
      return;
    }

    state.activeTable = {
      schema: button.dataset.schema,
      table: button.dataset.table
    };
    renderNavigation();

    try {
      await loadTable("browse", 0);
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.browseButton.addEventListener("click", async () => {
    if (!state.activeTable) {
      showToast("Pilih tabel dulu.", "error");
      return;
    }

    try {
      await loadTable("browse", 0);
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.structureButton.addEventListener("click", async () => {
    if (!state.activeTable) {
      showToast("Pilih tabel dulu.", "error");
      return;
    }

    try {
      await loadTable("structure");
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.limitSelect.addEventListener("change", async () => {
    if (!state.activeTable || state.activeMode !== "browse") {
      return;
    }

    try {
      await loadTable("browse", 0);
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.prevPageButton.addEventListener("click", async () => {
    if (!state.tableRows) {
      return;
    }

    const nextOffset = Math.max(0, state.tableRows.offset - state.tableRows.limit);
    try {
      await loadTable("browse", nextOffset);
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.nextPageButton.addEventListener("click", async () => {
    if (!state.tableRows) {
      return;
    }

    const nextOffset = state.tableRows.offset + state.tableRows.limit;
    try {
      await loadTable("browse", nextOffset);
    } catch (error) {
      showToast(error.message, "error");
    }
  });

  elements.tableDetails.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-row-index]");
    if (!button) {
      return;
    }

    try {
      await deleteRow(Number(button.dataset.rowIndex));
    } catch (error) {
      showToast(error.message, "error");
    }
  });
}

async function bootstrap() {
  bindEvents();
  try {
    await refreshSession();
    await refreshNavigation();
  } catch (_error) {
    elements.connectDialog.showModal();
  }
}

bootstrap();
