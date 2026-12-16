const WATCHLIST_DOMAINS = [
  { label: "All", query: "" },
  { label: "localhost", query: "localhost" },
  { label: "192.168.0.1", query: "192.168.0.1" },
  { label: "google.com", query: "google.com" },
  { label: "googleusercontent", query: "googleusercontent.com" },
  { label: "tasksboard.com", query: "tasksboard.com" },
  { label: "hatchable.site", query: "hatchable.site" },
  { label: "aboutme.com", query: "aboutme.com" },
  { label: "chatgpt.com", query: "chatgpt.com" },
  { label: "chrome.google.com", query: "chrome.google.com" },
  { label: "roblox.com", query: "roblox.com" }
];

function classifyRisk(hostPermissions = []) {
  if (!hostPermissions || hostPermissions.length === 0) {
    return { level: "LOW", label: "SANDBOXED", css: "risk-low" };
  }
  const broad = hostPermissions.some(h =>
    h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*"
  );
  if (broad) {
    return { level: "HIGH", label: "ALL SITES", css: "risk-high" };
  }
  return { level: "MED", label: "DOMAIN SPECIFIC", css: "risk-med" };
}

function extensionMatchesDomain(ext, domainQuery) {
  if (!domainQuery) return true;
  const hosts = ext.hostPermissions || [];
  const hasBroad = hosts.some(h => h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*");
  if (hasBroad) return true;
  return hosts.some(h => h.toLowerCase().includes(domainQuery.toLowerCase()));
}

function buildWatchlist() {
  const bar = document.getElementById("watchlistBar");
  WATCHLIST_DOMAINS.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.className = "pill" + (idx === 0 ? " active" : "");
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("searchInput").value = item.query;
      loadAll();
    });
    bar.appendChild(btn);
  });
}

function applyProfile(mode) {
  const selfId = chrome.runtime.id;
  chrome.management.getAll(exts => {
    exts.forEach(ext => {
      if (ext.type !== "extension" || ext.id === selfId) return;
      const risk = classifyRisk(ext.hostPermissions);
      if (mode === "LOCKDOWN") {
        // Disable all broad <all_urls> extensions when accessing 192.168.0.1, Drive, or Camera/Mic apps
        if (risk.level === "HIGH" && ext.enabled) {
          chrome.management.setEnabled(ext.id, false);
        }
      } else if (mode === "DEV") {
        // Keep sandboxed & domain-specific tools active; disable non-essential broad extensions
        const isDevTool = (ext.hostPermissions || []).some(h => h.includes("localhost") || h.includes("127.0.0.1"));
        if (risk.level === "HIGH" && !isDevTool && ext.enabled) {
          chrome.management.setEnabled(ext.id, false);
        }
      } else if (mode === "RESTORE") {
        if (!ext.enabled) {
          chrome.management.setEnabled(ext.id, true);
        }
      }
    });
    setTimeout(loadAll, 250);
  });
}

function renderExtensions(extensions) {
  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  const riskFilter = document.getElementById("riskFilter").value;
  const grid = document.getElementById("extGrid");
  const statsBar = document.getElementById("statsBar");

  let highCount = 0, medCount = 0, lowCount = 0;

  const filtered = extensions.filter(ext => {
    if (ext.type !== "extension") return false;
    const risk = classifyRisk(ext.hostPermissions);
    if (risk.level === "HIGH") highCount++;
    else if (risk.level === "MED") medCount++;
    else lowCount++;

    const isDomainQuery = query.includes(".") || query === "localhost";
    const matchesSearch = isDomainQuery
      ? extensionMatchesDomain(ext, query)
      : (ext.name.toLowerCase().includes(query) || ext.id.toLowerCase().includes(query) || (ext.hostPermissions || []).join(" ").toLowerCase().includes(query));

    const matchesRisk = riskFilter === "ALL" || risk.level === riskFilter;
    return matchesSearch && matchesRisk;
  });

  statsBar.textContent = `Showing: ${filtered.length} | Total Installed: ${highCount + medCount + lowCount} | All Sites: ${highCount} | Domain-Specific: ${medCount} | Sandboxed: ${lowCount}`;
  grid.innerHTML = "";

  filtered.forEach(ext => {
    const risk = classifyRisk(ext.hostPermissions);
    const hostsText = (ext.hostPermissions && ext.hostPermissions.length > 0)
      ? ext.hostPermissions.join(", ")
      : "No website host permissions requested.";

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div>
        <div class="card-header">
          <span class="title">${ext.name}</span>
          <span class="badge ${risk.css}">${risk.label}</span>
        </div>
        <div class="meta">v${ext.version} • ${ext.enabled ? "Enabled" : "Disabled"} • ID: ${ext.id}</div>
        <div class="hosts"><strong>Site Access:</strong> ${hostsText}</div>
      </div>
      <div class="actions">
        <button class="toggle-btn">${ext.enabled ? "Disable" : "Enable"}</button>
        <button class="secondary site-btn">Site Settings</button>
      </div>

`;
card.querySelector(".toggle-btn").addEventListener("click", () => {
chrome.management.setEnabled(ext.id, !ext.enabled, loadAll);
});
card.querySelector(".site-btn").addEventListener("click", () => {
chrome.tabs.create({ url: chrome://extensions/?id=${ext.id} });
});
grid.appendChild(card);
});
}
function loadAll() {
chrome.management.getAll(exts => renderExtensions(exts));
}
document.getElementById("searchInput").addEventListener("input", loadAll);
document.getElementById("riskFilter").addEventListener("change", loadAll);
document.getElementById("profDev").addEventListener("click", () => applyProfile("DEV"));
document.getElementById("profLockdown").addEventListener("click", () => applyProfile("LOCKDOWN"));
document.getElementById("profRestore").addEventListener("click", () => applyProfile("RESTORE"));
document.getElementById("openSiteSettings").addEventListener("click", () => {
chrome.tabs.create({ url: "chrome://settings/content" });
});
document.getElementById("openRecentPerms").addEventListener("click", () => {
chrome.tabs.create({ url: "chrome://settings/content/all" });
});
document.addEventListener("DOMContentLoaded", () => {
buildWatchlist();
loadAll();
});
