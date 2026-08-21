# Privacy Policy for WatchTime Tracker

**Last updated:** August 21, 2026

**WatchTime Tracker** ("the Extension") is dedicated to protecting user privacy. This Privacy Policy describes how the extension handles user data.

---

## 1. Local-Only Storage (Zero Data Collection)
- **100% Client-Side**: All data collected by the Extension (such as watch time duration, domain names of media players, and user-configured limits) is stored exclusively on the user's local machine using Chrome's local storage API (`chrome.storage.local`).
- **No Remote Servers**: The Extension does not operate any remote servers, analytics databases, or backend infrastructure.
- **No Third-Party Analytics**: The Extension does not use Google Analytics, tracking pixels, or any third-party telemetry libraries.

---

## 2. Types of Data Handled Locally
The extension handles the following categories of data strictly on the user's device:
1. **Playback Duration**: Seconds of media playback categorized into "Active Tab" and "Hidden Tab" time.
2. **Platform Domain Names**: Hostnames of sites where media is played (e.g. `youtube.com`, `netflix.com`). URLs are stripped of personal query parameters and hash fragments before storage.
3. **User Preferences**: User-configured watch time limits, alert sound preferences, and notification settings.

---

## 3. Data Retention & User Control
- **Auto-Pruning**: Historical records are retained locally according to the user's selected retention setting (30, 60, 90, 365 days, or user-deleted).
- **Export & Portability**: Users can export all stored data in JSON and CSV formats at any time.
- **Permanent Deletion**: Users can permanently erase all stored data with a single click in the Options page ("Clear All Data") or by uninstalling the extension.

---

## 4. Permissions Usage
- `storage`: Required to save user limits and daily playback statistics locally.
- `alarms`: Required to perform scheduled midnight day rollover and local data maintenance.
- `notifications`: Required to display optional desktop warning notifications when time limits are reached.
- `tabs`: Required to detect when the tab playing media is in the active focused window or in a hidden background tab.
- `<all_urls>` (Host Permissions): Required to detect HTML5 `<video>` and `<audio>` elements across websites where users watch media.

---

## 5. Contact & Inquiries
For questions or concerns regarding this Privacy Policy, please open an issue on the official GitHub repository.
