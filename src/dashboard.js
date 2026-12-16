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

function renderExtensions(extensions) {
  const query = document.getElementById("searchInput").value.toLowerCase();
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

    const hostsStr = (ext.hostPermissions || []).join(" ").toLowerCase();
    const matchesSearch = ext.name.toLowerCase().includes(query) || ext.id.toLowerCase().includes(query) || hostsStr.includes(query);
    const matchesRisk = riskFilter === "ALL" || risk.level === riskFilter;
    return matchesSearch && matchesRisk;
  });

  statsBar.textContent = `Total: ${highCount + medCount + lowCount} | All Sites (High): ${highCount} | Domain-Specific: ${medCount} | Sandboxed: ${lowCount}`;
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
      chrome.tabs.create({ url: `chrome://extensions/?id=${ext.id}` });
    });

    grid.appendChild(card);
  });
}

function loadAll() {
  chrome.management.getAll(exts => renderExtensions(exts));
}

document.getElementById("searchInput").addEventListener("input", loadAll);
document.getElementById("riskFilter").addEventListener("change", loadAll);
document.getElementById("openGlobalSiteSettings").addEventListener("click", () => {
  chrome.tabs.create({ url: "chrome://settings/content/siteData" });
});

document.addEventListener("DOMContentLoaded", loadAll);
