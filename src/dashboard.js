window.onerror = function(msg, url, line) {
  var bar = document.getElementById("statsBar");
  if (bar) {
    bar.style.color = "#f87171";
    bar.textContent = "JS Error (line " + line + "): " + msg;
  }
};

const DEFAULT_DOMAINS = [
  { domain: "localhost", policy: "DEV" },
  { domain: "192.168.0.1", policy: "STRICT" },
  { domain: "google.com", policy: "AUDIT" },
  { domain: "tasksboard.com", policy: "DEV" },
  { domain: "hatchable.site", policy: "DEV" },
  { domain: "chatgpt.com", policy: "STRICT" },
  { domain: "roblox.com", policy: "AUDIT" }
];

let customDomains = DEFAULT_DOMAINS.slice();
let activeDomainFilter = "";
let lastFilteredExtensions = [];

function getSafeHosts(ext) {
  return Array.isArray(ext.hostPermissions) ? ext.hostPermissions : [];
}

function classifyRisk(hostPermissions) {
  const hosts = Array.isArray(hostPermissions) ? hostPermissions : [];
  if (hosts.length === 0) return { level: "LOW", label: "SANDBOXED", css: "risk-low" };
  const broad = hosts.some(h => h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*");
  return broad ? { level: "HIGH", label: "ALL SITES", css: "risk-high" } : { level: "MED", label: "DOMAIN SPECIFIC", css: "risk-med" };
}

function cleanDomain(raw) {
  return String(raw || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].split(":")[0];
}

function extensionMatchesDomain(ext, domainQuery) {
  if (!domainQuery) return true;
  const target = cleanDomain(domainQuery);
  const hosts = getSafeHosts(ext);
  if (hosts.some(h => h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*")) return true;
  return hosts.some(h => h.toLowerCase().includes(target));
}

function getMatchedPolicies(ext) {
  const matched = customDomains.filter(item => extensionMatchesDomain(ext, item.domain));
  return matched.length > 0 ? matched.map(item => item.domain + " [" + item.policy + "]").join("; ") : "None";
}

function escapeCsvField(value) {
  const str = String(value === null || value === undefined ? "" : value);
  return '"' + str.replace(/"/g, '""') + '"';
}

function exportAuditCsv() {
  const rows = [];
  rows.push(["Extension Name", "Extension ID", "Version", "Status", "Access Tier", "Matched Domain Policies", "Host Permissions"].map(escapeCsvField).join(","));
  lastFilteredExtensions.forEach(ext => {
    const risk = classifyRisk(ext.hostPermissions);
    const hosts = getSafeHosts(ext);
    const hostsStr = hosts.length > 0 ? hosts.join("; ") : "None";
    const row = [
      ext.name,
      ext.id,
      ext.version,
      ext.enabled ? "Enabled" : "Disabled",
      risk.label,
      getMatchedPolicies(ext),
      hostsStr
    ].map(escapeCsvField).join(",");
    rows.push(row);
  });
  const csvContent = "\uFEFF" + rows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rkm-extension-audit-" + dateStr + ".csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function saveDomains(cb) {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ rkmCustomDomains: customDomains }, () => { if (cb) cb(); });
  } else {
    localStorage.setItem("rkmCustomDomains", JSON.stringify(customDomains));
    if (cb) cb();
  }
}

function loadDomains(cb) {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get("rkmCustomDomains", res => {
      if (res && Array.isArray(res.rkmCustomDomains) && res.rkmCustomDomains.length > 0) {
        customDomains = res.rkmCustomDomains;
      } else {
        customDomains = DEFAULT_DOMAINS.slice();
        saveDomains();
      }
      if (cb) cb();
    });
  } else {
    try {

const s = JSON.parse(localStorage.getItem("rkmCustomDomains"));
if (Array.isArray(s) && s.length) customDomains = s;
} catch (e) {}
if (cb) cb();
}
}
function enforceDomainRule(item) {
activeDomainFilter = item.domain;
document.getElementById("searchInput").value = item.domain;
if (item.policy === "STRICT") applyProfile("LOCKDOWN");
else if (item.policy === "DEV") applyProfile("DEV");
else loadAll();
}
function renderDomainChips(allExtensions) {
const container = document.getElementById("domainChipsContainer");
if (!container) return;
container.innerHTML = "";
customDomains.forEach((item, index) => {
const activeCount = allExtensions.filter(e => e.type === "extension" && e.enabled && extensionMatchesDomain(e, item.domain)).length;
const chip = document.createElement("div");
chip.className = "domain-chip" + (activeDomainFilter === item.domain ? " active" : "");
const tag = document.createElement("span");
tag.className = "policy-tag pol-" + item.policy;
tag.textContent = item.policy;
const link = document.createElement("span");
link.className = "link";
link.textContent = item.domain + " (" + activeCount + ")";
link.addEventListener("click", () => enforceDomainRule(item));
const siteBtn = document.createElement("button");
siteBtn.className = "secondary";
siteBtn.style.cssText = "padding:2px 6px;font-size:0.7rem;";
siteBtn.textContent = "Site Info";
siteBtn.addEventListener("click", () => {
const proto = (item.domain.startsWith("192.168.") || item.domain.startsWith("localhost")) ? "http://" : "https://";
chrome.tabs.create({ url: "chrome://settings/content/siteDetails?site=" + encodeURIComponent(proto + item.domain) });
});
const delBtn = document.createElement("button");
delBtn.className = "danger";
delBtn.textContent = "×";
delBtn.addEventListener("click", () => {
customDomains.splice(index, 1);
if (activeDomainFilter === item.domain) {
activeDomainFilter = "";
document.getElementById("searchInput").value = "";
}
saveDomains(loadAll);
});
chip.append(tag, link, siteBtn, delBtn);
container.appendChild(chip);
});
}
function applyProfile(mode) {
const selfId = chrome.runtime.id;
chrome.management.getAll(exts => {
exts.forEach(ext => {
if (ext.type !== "extension" || ext.id === selfId) return;
const risk = classifyRisk(ext.hostPermissions);
if (mode === "LOCKDOWN" && risk.level === "HIGH" && ext.enabled) {
chrome.management.setEnabled(ext.id, false);
} else if (mode === "DEV") {
const isDev = getSafeHosts(ext).some(h => h.includes("localhost") || h.includes("127.0.0.1"));
if (risk.level === "HIGH" && !isDev && ext.enabled) chrome.management.setEnabled(ext.id, false);
} else if (mode === "RESTORE" && !ext.enabled) {
chrome.management.setEnabled(ext.id, true);
}
});
setTimeout(loadAll, 250);
});
}
function renderExtensions(extensions) {
renderDomainChips(extensions);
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
const hosts = getSafeHosts(ext);
const isDomainQuery = query.includes(".") || query.includes("localhost");
const matchesSearch = isDomainQuery
? extensionMatchesDomain(ext, query)
: (ext.name.toLowerCase().includes(query) || ext.id.toLowerCase().includes(query) || hosts.join(" ").toLowerCase().includes(query));
return matchesSearch && (riskFilter === "ALL" || risk.level === riskFilter);
});
lastFilteredExtensions = filtered;
statsBar.textContent = "Showing: " + filtered.length + " | Total Installed: " + (highCount + medCount + lowCount) + " | All Sites: " + highCount + " | Domain-Specific: " + medCount + " | Sandboxed: " + lowCount;
grid.innerHTML = "";
filtered.forEach(ext => {
const risk = classifyRisk(ext.hostPermissions);
const hosts = getSafeHosts(ext);
const hostsText = hosts.length > 0 ? hosts.join(", ") : "No website host permissions requested.";
const card = document.createElement("div");
card.className = "card";
const top = document.createElement("div");
const header = document.createElement("div");
header.className = "card-header";
const title = document.createElement("span");
title.className = "title";
title.textContent = ext.name;
const badge = document.createElement("span");
badge.className = "badge " + risk.css;
badge.textContent = risk.label;
header.append(title, badge);
const meta = document.createElement("div");
meta.className = "meta";
meta.textContent = "v" + ext.version + " • " + (ext.enabled ? "Enabled" : "Disabled") + " • ID: " + ext.id;
const hostsDiv = document.createElement("div");
hostsDiv.className = "hosts";
const strong = document.createElement("strong");
strong.textContent = "Site Access: ";
hostsDiv.append(strong, document.createTextNode(hostsText));
top.append(header, meta, hostsDiv);
const actions = document.createElement("div");
actions.className = "actions";
const toggleBtn = document.createElement("button");
toggleBtn.textContent = ext.enabled ? "Disable" : "Enable";
toggleBtn.addEventListener("click", () => chrome.management.setEnabled(ext.id, !ext.enabled, loadAll));
const siteBtn = document.createElement("button");
siteBtn.className = "secondary";
siteBtn.textContent = "Site Settings";
siteBtn.addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/?id=" + ext.id }));
actions.append(toggleBtn, siteBtn);
card.append(top, actions);
grid.appendChild(card);
});
}
function loadAll() {
chrome.management.getAll(exts => renderExtensions(exts));
}
function initDashboard() {
document.getElementById("searchInput").addEventListener("input", loadAll);
document.getElementById("riskFilter").addEventListener("change", loadAll);
document.getElementById("exportCsvBtn").addEventListener("click", exportAuditCsv);
document.getElementById("addDomainBtn").addEventListener("click", () => {
const clean = cleanDomain(document.getElementById("newDomainInput").value);
const policy = document.getElementById("newDomainPolicy").value;
if (!clean) return;
const idx = customDomains.findIndex(d => d.domain === clean);
if (idx >= 0) customDomains[idx].policy = policy;
else customDomains.push({ domain: clean, policy: policy });
document.getElementById("newDomainInput").value = "";
saveDomains(loadAll);
});
document.getElementById("clearFilterBtn").addEventListener("click", () => {
activeDomainFilter = "";
document.getElementById("searchInput").value = "";
loadAll();
});
document.getElementById("profDev").addEventListener("click", () => applyProfile("DEV"));
document.getElementById("profLockdown").addEventListener("click", () => applyProfile("LOCKDOWN"));
document.getElementById("profRestore").addEventListener("click", () => applyProfile("RESTORE"));
document.getElementById("openSiteSettings").addEventListener("click", () => chrome.tabs.create({ url: "chrome://settings/content" }));
loadDomains(loadAll);
}
if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", initDashboard);
} else {
initDashboard();
}
