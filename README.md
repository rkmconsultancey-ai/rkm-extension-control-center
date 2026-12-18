# RKM Extension Control Center (`RKM-PRJ-030`)

Manifest V3 browser extension and workstation governance dashboard by **RKM CONSULTANCE** to audit, toggle, and export installed Chrome extensions.

## Features
* **Live Extension Inventory:** Lists all installed extensions with version, install source (`normal`, `development`, `sideload`), and permission counts.
* **Broad-Access Flagging:** Highlights extensions requesting wide host access (`<all_urls>`, `*://*/*`) or sensitive APIs (`management`, `tabs`, `cookies`, `nativeMessaging`).
* **One-Click Toggle:** Enable or disable extensions directly from the popup dashboard.
* **JSON Audit Export:** Download a timestamped workstation governance snapshot for compliance tracking.

## Load Unpacked in Chrome (ChromeOS)
1. Open `chrome://extensions` in your Chrome browser.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select `Linux files -> Mjunior -> Projects -> rkm-extension-control-center`.
