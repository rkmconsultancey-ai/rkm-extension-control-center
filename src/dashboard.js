const listEl = document.getElementById("ext-list");
function loadExtensions() {
  chrome.management.getAll((extensions) => {
    listEl.innerHTML = "";
    extensions.forEach((ext) => {
      if (ext.id === chrome.runtime.id) return;
      const card = document.createElement("div");
      card.className = "ext-card";
      card.innerHTML = `<div><strong>${ext.name} (v${ext.version})</strong><br><small>ID: ${ext.id}</small></div>`;
      const btn = document.createElement("button");
      btn.textContent = ext.enabled ? "Enabled (Disable)" : "Disabled (Enable)";
      btn.className = ext.enabled ? "on" : "off";
      btn.onclick = () => chrome.management.setEnabled(ext.id, !ext.enabled, loadExtensions);
      card.appendChild(btn);
      listEl.appendChild(card);
    });
  });
}
loadExtensions();
