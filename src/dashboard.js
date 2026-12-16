const DEFAULT_DOMAINS = [
  { domain: "localhost", policy: "DEV" },
  { domain: "192.168.0.1", policy: "STRICT" },
  { domain: "google.com", policy: "AUDIT" },
  { domain: "tasksboard.com", policy: "DEV" },
  { domain: "hatchable.site", policy: "DEV" },
  { domain: "chatgpt.com", policy: "STRICT" },
  { domain: "roblox.com", policy: "AUDIT" }
];

let customDomains = new Array();
let activeDomainFilter = "";

function getSafeHosts(ext) {
  return Array.isArray(ext.hostPermissions) ? ext.hostPermissions : new Array();
}

function classifyRisk(hostPermissions) {
  const hosts = Array.isArray(hostPermissions) ? hostPermissions : new Array();
  if (hosts.length === 0) {
    return { level: "LOW", label: "SANDBOXED", css: "risk-low" };
  }
  const broad = hosts.some(function(h) {
    return h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*";
  });
  if (broad) {
    return { level: "HIGH", label: "ALL SITES", css: "risk-high" };
  }
  return { level: "MED", label: "DOMAIN SPECIFIC", css: "risk-med" };
}

function extensionMatchesDomain(ext, domainQuery) {
  if (!domainQuery) return true;
  const cleanHost = domainQuery.replace(/^https?:\/\//, "").split(":")[0].toLowerCase();
  const hosts = getSafeHosts(ext);
  const hasBroad = hosts.some(function(h) {
    return h.includes("<all_urls>") || h === "*://*/*" || h === "http://*/*" || h === "https://*/*";
  });
  if (hasBroad) return true;
  return hosts.some(function(h) {
    return h.toLowerCase().includes(cleanHost);
  });
}

function saveDomains(cb) {
  chrome.storage.local.set({ rkmCustomDomains: customDomains }, function() {
    if (cb) cb();
  });
}

function loadDomains(cb) {
  chrome.storage.local.get(["rkmCustomDomains"], function(res) {
    if (Array.isArray(res.rkmCustomDomains) && res.rkmCustomDomains.length > 0) {
      customDomains = res.rkmCustomDomains;
    } else {
      customDomains = DEFAULT_DOMAINS.slice();
      saveDomains();
    }
    if (cb) cb();
  });
}

function enforceDomainRule(item) {
  activeDomainFilter = item.domain;
  document.getElementById("searchInput").value = item.domain;

  if (item.policy === "STRICT") {
    applyProfile("LOCKDOWN");
  } else if (item.policy === "DEV") {
    applyProfile("DEV");
  } else {
    loadAll();
  }
}

function renderDomainChips(allExtensions) {
  const container = document.getElementById("domainChipsContainer");
  container.innerHTML = "";

  customDomains.forEach(function(item, index) {
    const activeCount = allExtensions.filter(function(e) {
      return e.type === "extension" && e.enabled && extensionMatchesDomain(e, item.domain);
    }).length;

    const chip = document.createElement("div");
    chip.className = "domain-chip" + (activeDomainFilter === item.domain ? " active" : "");

    const tag = document.createElement("span");
    tag.className = "policy-tag pol-" + item.policy;
    tag.textContent = item.policy;

    const link = document.createElement("span");
    link.className = "link";
    link.title = "Filter & enforce policy for " + item.domain;
    link.textContent = item.domain + " (" + activeCount + ")";
    link.addEventListener("click", function() { enforceDomainRule(item); });

    const siteBtn = document.createElement("button");
    siteBtn.className = "secondary";
    siteBtn.style.padding = "2px 6px";
    siteBtn.style.fontSize = "0.7rem";
    siteBtn.textContent = "Site Info";
    siteBtn.addEventListener("click", function() {
      const proto = (item.domain.indexOf("192.168.") === 0 || item.domain.indexOf("localhost") === 0) ? "http://" : "https://";
      const targetUrl = encodeURIComponent(proto + item.domain);
      chrome.tabs.create({ url: "chrome://settings/content/siteDetails?site=" + targetUrl });
    });

    const delBtn = document.createElement("button");
    delBtn.className = "danger";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", function() {
      customDomains.splice(index, 1);
      if (activeDomainFilter === item.domain) {
        activeDomainFilter = "";
        document.getElementById("searchInput").value = "";
      }
      saveDomains(loadAll);
    });

    chip.appendChild(tag);
    chip.appendChild(link);
    chip.appendChild(siteBtn);
    chip.appendChild(delBtn);
    container.appendChild(chip);
  });
}

function applyProfile(mode) {
  const selfId = chrome.runtime.id;
  chrome.management.getAll(function(exts) {
    exts.forEach(function(ext) {
      if (ext.type !== "extension" || ext.id === selfId) return;
      const risk = classifyRisk(ext.hostPermissions);
      if (mode === "LOCKDOWN") {
        if (risk.level === "HIGH" && ext.enabled) {
          chrome.management.setEnabled(ext.id, false);
        }
      } else if (mode === "DEV") {
        const hosts = getSafeHosts(ext);
        const isDevTool = hosts.some(function(h) { return h.includes("localhost") || h.includes("127.0.0.1"); });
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
  renderDomainChips(extensions);

  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  const riskFilter = document.getElementById("riskFilter").value;
  const grid = document.getElementById("extGrid");
  const statsBar = document.getElementById("statsBar");

  let highCount = 0;
  let medCount = 0;
  let lowCount = 0;

  const filtered = extensions.filter(function(ext) {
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

    const matchesRisk = riskFilter === "ALL" || risk.level === riskFilter;
    return matchesSearch && matchesRisk;
  });

  statsBar.textContent = "Showing: " + filtered.length + " | Total Installed: " + (highCount + medCount + lowCount) + " | All Sites: " + highCount + " | Domain-Specific: " + medCount + " | Sandboxed: " + lowCount;
  grid.innerHTML = "";

  filtered.forEach(function(ext) {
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

    header.appendChild(title);
    header.appendChild(badge);

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = "v" + ext.version + " • " + (ext.enabled ? "Enabled" : "Disabled") + " • ID: " + ext.id;

    const hostsDiv = document.createElement("div");
    hostsDiv.className = "hosts";
    const strong = document.createElement("strong");
    strong.textContent = "Site Access: ";
    hostsDiv.appendChild(strong);
    hostsDiv.appendChild(document.createTextNode(hostsText));

    top.appendChild(header);
    top.appendChild(meta);
    top.appendChild(hostsDiv);

    const actions = document.createElement("div");
    actions.className = "actions";

    const toggleBtn = document.createElement("button");
    toggleBtn.textContent = ext.enabled ? "Disable" : "Enable";
    toggleBtn.addEventListener("click", function() {
      chrome.management.setEnabled(ext.id, !ext.enabled, loadAll);
    });

    const siteBtn = document.createElement("button");
    siteBtn.className = "secondary";
    siteBtn.textContent = "Site Settings";
    siteBtn.addEventListener("click", function() {
      chrome.tabs.create({ url: "chrome://extensions/?id=" + ext.id });
    });

    actions.appendChild(toggleBtn);
    actions.appendChild(siteBtn);

    card.appendChild(top);
    card.appendChild(actions);
    grid.appendChild(card);
  });
}

function loadAll() {
  chrome.management.getAll(function(exts) {
    renderExtensions(exts);
  });
}

document.getElementById("addDomainBtn").addEventListener("click", function() {
  const rawInput = document.getElementById("newDomainInput").value.trim().toLowerCase();
  const clean = rawInput.replace(/^https?:\/\//, "").split("/")[0];
  const policy = document.getElementById("newDomainPolicy").value;
  if (!clean) return;

  const existingIdx = customDomains.findIndex(function(d) { return d.domain === clean; });
  if (existingIdx >= 0) {
    customDomains[existingIdx].policy = policy;
  } else {
    customDomains.push({ domain: clean, policy: policy });
  }
  document.getElementById("newDomainInput").value = "";
  saveDomains(loadAll);
});

document.getElementById("clearFilterBtn").addEventListener("click", function() {
  activeDomainFilter = "";
  document.getElementById("searchInput").value = "";
  loadAll();
});

document.getElementById("searchInput").addEventListener("input", loadAll);
document.getElementById("riskFilter").addEventListener("change", loadAll);
document.getElementById("profDev").addEventListener("click", function() { applyProfile("DEV"); });

document.getElementById("profLockdown").addEventListener("click", function() { applyProfile("LOCKDOWN"); });
document.getElementById("profRestore").addEventListener("click", function() { applyProfile("RESTORE"); });
document.getElementById("openSiteSettings").addEventListener("click", function() {
chrome.tabs.create({ url: "chrome://settings/content" });
});
document.addEventListener("DOMContentLoaded", function() {
loadDomains(loadAll);
});
