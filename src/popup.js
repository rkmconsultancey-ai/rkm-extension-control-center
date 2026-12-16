document.getElementById("toggleDark").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      document.documentElement.style.filter =
        document.documentElement.style.filter === "invert(1)" ? "" : "invert(1)";
    }
  });
});
