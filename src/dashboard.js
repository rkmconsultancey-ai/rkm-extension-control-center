window.onerror = function(msg, url, line) {
  var bar = document.getElementById("statsBar");
  if (bar) { bar.style.color = "#f87171"; bar.textContent = "JS Error (line " + line + "): " + msg; }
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
  return broad ? { level: "HIGH", label: "ALL SITAS", css: "risk-high" } : { level: "MED", label: "DOMAIN SPECIFIC", css: "risk-med" };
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

f