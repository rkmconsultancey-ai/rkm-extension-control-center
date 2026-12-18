const HIGH_RISK_HOSTS = ["<all_urls>", "*://*/*", "http://*/*", "https://*/*"];
const HIGH_RISK_PERMS = ["cookies", "webRequest", "debugger", "management", "nativeMessaging", "tabs"];

let allExtensions = [];

function hasBroadAccess(ext) {
  const hosts = ext.hostPermissions || [];
  const perms = ext.permissions || [];
  return hosts.some(h => HIGH_RISK_HOSTS.includes(h)) || perms.some(p => HIGH_RISK_PERMS.includes(p));
}

function updateStats(list) {
  document.getElementById("totalCount").textContent = list.length;
  document.getElementById("enabledCount").textContent = list.filter(e => e.enabled).length;
  document.getElementById("highRiskCount").textContent = list.filter(hasBroadAccess).length;
}

function renderList() {
  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  const filter = document.getElementById("filterSelect").value;
  const container = document.getElementById("extList");
  container.innerHTML = "";

  const filtered = allExtensions.filter(ext => {
    if (query && !ext.name.toLowerCase().includes(query) && !ext.id.toLowerCase().includes(query)) {
      return false;
    }
    if (filter === "enabled") return ext.enabled;
    if (filter === "disabled") return !ext.enabled;
    if (filter === "risk") return hasBroadAccess(ext);
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="ext-meta">No extensions match your filter.</div>`;
    return;
  }

  for (const ext of filtered) {
    const card = document.createElement("div");
    card.className = "ext-card";

    const broad = hasBroadAccess(ext);
    const permCount = (ext.permissions?.length || 0) + (ext.hostPermissions?.length || 0);

    card.innerHTML = `
      <div class="ext-info">
        <div class="ext-name" title="${ext.name}">${ext.name}</div>
        <div class="ext-meta">v${ext.version} • ${ext.installType} • ${permCount} permissions</div>
        ${broad ? `<span class="risk-tag">Broad Access</span>` : ""}
      </div>
      <button class="toggle-btn ${ext.enabled ? "on" : "off"}">
        ${ext.enabled ? "Enabled" : "Disabled"}
      </button>
    `;

    const btn = card.querySelector("button");
    btn.addEventListener("click", () => {
      chrome.management.setEnabled(ext.id, !ext.enabled, loadExtensions);
    });

    container.appendChild(card);
  }
}

function loadExtensions() {
  chrome.management.getAll(items => {
    allExtensions = items
      .filter(item => item.type === "extension" && item.id !== chrome.runtime.id)
      .sort((a, b) => a.name.localeCompare(b.name));
    updateStats(allExtensions);
    renderList();
  });
}

document.getElementById("searchInput").addEventListener("input", renderList);
document.getElementById("filterSelect").addEventListener("change", renderList);

document.getElementById("exportBtn").addEventListener("click", () => {
  const report = {
    generatedAt: new Date().toISOString(),
    total: allExtensions.length,
    extensions: allExtensions.map(e => ({
      id: e.id,
      name: e.name,
      version: e.version,
      enabled: e.enabled,
      installType: e.installType,
      broadAccess: hasBroadAccess(e),
      permissions: e.permissions || [],
      hostPermissions: e.hostPermissions || []
    }))
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rkm-extension-audit-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.addEventListener("DOMContentLoaded", loadExtensions);

document.getElementById("openDashboardBtn")?.addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
});

const POPUP_PRESET_KEY = "rkm_governance_presets";

function loadPopupPresets() {
  const select = document.getElementById("popupPresetSelect");
  if (!select) return;
  chrome.storage.local.get([POPUP_PRESET_KEY], res => {
    const presets = res[POPUP_PRESET_KEY] || {};
    const names = Object.keys(presets).sort();
    select.innerHTML = `<option value="">${names.length ? "Switch Governance Profile..." : "No Saved Profiles (Create in Full View)"}</option>`;
    for (const name of names) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = `${name} (${presets[name].length} active)`;
      select.appendChild(opt);
    }
  });
}

document.getElementById("popupPresetSelect")?.addEventListener("change", e => {
  const chosen = e.target.value;
  if (!chosen) return;

  chrome.storage.local.get([POPUP_PRESET_KEY], async res => {
    const presets = res[POPUP_PRESET_KEY] || {};
    const allowSet = new Set(presets[chosen] || []);
    for (const ext of allExtensions) {
      const shouldEnable = allowSet.has(ext.id);
      if (ext.enabled !== shouldEnable) {
        await new Promise(resolve => chrome.management.setEnabled(ext.id, shouldEnable, resolve));
      }
    }
    e.target.value = "";
    loadExtensions();
  });
});

document.addEventListener("DOMContentLoaded", loadPopupPresets);
