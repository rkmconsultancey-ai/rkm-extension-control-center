const BROAD_HOSTS = ["<all_urls>", "*://*/*", "http://*/*", "https://*/*"];
const SENSITIVE_PERMS = ["cookies", "webRequest", "webRequestBlocking", "debugger", "management", "nativeMessaging", "tabs", "proxy", "privacy"];

let inventory = [];
const selectedIds = new Set();

function classifyRisk(ext) {
  const hosts = ext.hostPermissions || [];
  const perms = ext.permissions || [];
  const hasAllHosts = hosts.some(h => BROAD_HOSTS.includes(h));
  const sensitiveHits = perms.filter(p => SENSITIVE_PERMS.includes(p));

  if (hasAllHosts && sensitiveHits.length > 0) return { level: "HIGH", cls: "risk-high" };
  if (hasAllHosts || sensitiveHits.length > 0) return { level: "MEDIUM", cls: "risk-med" };
  return { level: "LOW", cls: "risk-low" };
}

function updateKPIs(list) {
  document.getElementById("kpiTotal").textContent = list.length;
  document.getElementById("kpiEnabled").textContent = list.filter(e => e.enabled).length;
  document.getElementById("kpiDisabled").textContent = list.filter(e => !e.enabled).length;
  document.getElementById("kpiRisk").textContent = list.filter(e => classifyRisk(e).level !== "LOW").length;
  document.getElementById("kpiDev").textContent = list.filter(e => e.installType === "development").length;
}

function updateSelectionUI() {
  const count = selectedIds.size;
  document.getElementById("selectedCounter").textContent = `${count} selected`;
  document.getElementById("bulkEnableBtn").disabled = count === 0;
  document.getElementById("bulkDisableBtn").disabled = count === 0;
}

function getFiltered() {
  const q = document.getElementById("searchBox").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;

  return inventory.filter(ext => {
    const risk = classifyRisk(ext).level;
    if (status === "enabled" && !ext.enabled) return false;
    if (status === "disabled" && ext.enabled) return false;
    if (status === "risk" && risk === "LOW") return false;
    if (status === "dev" && ext.installType !== "development") return false;

    if (q) {
      const haystack = [
        ext.name,
        ext.id,
        ...(ext.permissions || []),
        ...(ext.hostPermissions || [])
      ].join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function renderTable() {
  const tbody = document.getElementById("auditTableBody");
  tbody.innerHTML = "";
  const rows = getFiltered();

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7">No extensions match the current filter criteria.</td></tr>`;
    return;
  }

  for (const ext of rows) {
    const risk = classifyRisk(ext);
    const perms = ext.permissions || [];
    const hosts = ext.hostPermissions || [];

    const permBadges = perms.length
      ? perms.map(p => `<span class="pill ${SENSITIVE_PERMS.includes(p) ? "perm-warn" : ""}">${p}</span>`).join("")
      : `<span class="ext-id">None</span>`;

    const hostBadges = hosts.length
      ? hosts.map(h => `<span class="pill ${BROAD_HOSTS.includes(h) ? "perm-warn" : ""}">${h}</span>`).join("")
      : `<span class="ext-id">None</span>`;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="col-check">
        <input type="checkbox" class="row-check" data-id="${ext.id}" ${selectedIds.has(ext.id) ? "checked" : ""} />
      </td>
      <td>
        <div class="ext-title">${ext.name}</div>
        <div class="ext-id">${ext.id}</div>
      </td>
      <td>
        <div>v${ext.version}</div>
        <div class="ext-id">${ext.installType}</div>
      </td>
      <td><span class="pill ${risk.cls}">${risk.level}</span></td>
      <td>${permBadges}</td>
      <td>${hostBadges}</td>
      <td class="col-action">
        <button class="toggle-btn ${ext.enabled ? "on" : "off"}">
          ${ext.enabled ? "Enabled" : "Disabled"}
        </button>
      </td>
    `;

    tr.querySelector(".row-check").addEventListener("change", e => {
      if (e.target.checked) selectedIds.add(ext.id);
      else selectedIds.delete(ext.id);
      updateSelectionUI();
    });

    tr.querySelector(".toggle-btn").addEventListener("click", () => {
      chrome.management.setEnabled(ext.id, !ext.enabled, loadInventory);
    });

    tbody.appendChild(tr);
  }
}

function loadInventory() {
  chrome.management.getAll(items => {
    inventory = items
      .filter(i => i.type === "extension" && i.id !== chrome.runtime.id)
      .sort((a, b) => a.name.localeCompare(b.name));
    updateKPIs(inventory);
    updateSelectionUI();
    renderTable();
  });
}

async function applyBulkState(enable) {
  const ids = Array.from(selectedIds);
  for (const id of ids) {
    await new Promise(resolve => chrome.management.setEnabled(id, enable, resolve));
  }
  selectedIds.clear();
  loadInventory();
}

document.getElementById("selectAllBox").addEventListener("change", e => {
  const visible = getFiltered();
  if (e.target.checked) visible.forEach(ext => selectedIds.add(ext.id));
  else visible.forEach(ext => selectedIds.delete(ext.id));
  updateSelectionUI();
  renderTable();
});

document.getElementById("bulkEnableBtn").addEventListener("click", () => applyBulkState(true));
document.getElementById("bulkDisableBtn").addEventListener("click", () => applyBulkState(false));

document.getElementById("disableNonRkmBtn").addEventListener("click", async () => {
  for (const ext of inventory) {
    const keep = ext.name.toLowerCase().includes("rkm") || ext.installType === "development";
    if (!keep && ext.enabled) {
      await new Promise(resolve => chrome.management.setEnabled(ext.id, false, resolve));
    }
  }
  loadInventory();
});

document.getElementById("searchBox").addEventListener("input", renderTable);
document.getElementById("statusFilter").addEventListener("change", renderTable);
document.getElementById("refreshBtn").addEventListener("click", loadInventory);

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const payload = {
    exportedAt: new Date().toISOString(),
    totalExtensions: inventory.length,
    extensions: inventory.map(e => ({
      id: e.id,
      name: e.name,
      version: e.version,
      enabled: e.enabled,
      installType: e.installType,
      riskLevel: classifyRisk(e).level,
      permissions: e.permissions || [],
      hostPermissions: e.hostPermissions || []
    }))
  };
  downloadFile(JSON.stringify(payload, null, 2), `rkm-governance-audit-${new Date().toISOString().slice(0, 10)}.json`, "application/json");
});

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const header = ["id", "name", "version", "enabled", "installType", "riskLevel", "permissions", "hostPermissions"];
  const lines = [header.join(",")];
  for (const e of inventory) {
    const row = [
      e.id,
      `"${e.name.replace(/"/g, '""')}"`,
      e.version,
      e.enabled,
      e.installType,
      classifyRisk(e).level,
      `"${(e.permissions || []).join(";")}"`,
      `"${(e.hostPermissions || []).join(";")}"`
    ];
    lines.push(row.join(","));
  }
  downloadFile(lines.join("\n"), `rkm-governance-audit-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
});

document.addEventListener("DOMContentLoaded", loadInventory);

const PRESET_KEY = "rkm_governance_presets";

function renderPresets() {
  chrome.storage.local.get([PRESET_KEY], res => {
    const presets = res[PRESET_KEY] || {};
    const container = document.getElementById("presetList");
    container.innerHTML = "";
    const names = Object.keys(presets).sort();

    if (names.length === 0) {
      container.innerHTML = `<span class="ext-id">No saved profiles yet.</span>`;
      return;
    }

    for (const name of names) {
      const enabledIds = presets[name] || [];
      const chip = document.createElement("div");
      chip.className = "preset-chip";
      chip.innerHTML = `
        <button class="preset-apply" title="Restore ${enabledIds.length} enabled extension(s)">
          ${name} (${enabledIds.length})
        </button>
        <button class="preset-del" title="Delete profile">&times;</button>
      `;

      chip.querySelector(".preset-apply").addEventListener("click", async () => {
        const allowSet = new Set(enabledIds);
        for (const ext of inventory) {
          const shouldEnable = allowSet.has(ext.id);
          if (ext.enabled !== shouldEnable) {
            await new Promise(resolve => chrome.management.setEnabled(ext.id, shouldEnable, resolve));
          }
        }
        loadInventory();
      });

      chip.querySelector(".preset-del").addEventListener("click", () => {
        delete presets[name];
        chrome.storage.local.set({ [PRESET_KEY]: presets }, renderPresets);
      });

      container.appendChild(chip);
    }
  });
}

document.getElementById("savePresetBtn").addEventListener("click", () => {
  const input = document.getElementById("presetNameInput");
  const name = input.value.trim();
  if (!name) return;

  const enabledIds = inventory.filter(e => e.enabled).map(e => e.id);
  chrome.storage.local.get([PRESET_KEY], res => {
    const presets = res[PRESET_KEY] || {};
    presets[name] = enabledIds;
    chrome.storage.local.set({ [PRESET_KEY]: presets }, () => {
      input.value = "";
      renderPresets();
    });
  });
});

document.addEventListener("DOMContentLoaded", renderPresets);
