document.getElementById("toggleDark").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
    alert("Open a regular website (http:// or https://) to invert colors.");
    return;
  }
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      document.documentElement.style.filter =
        document.documentElement.style.filter === "invert(1)" ? "" : "invert(1)";
    }
  });
});

document.getElementById("openManager").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
});
