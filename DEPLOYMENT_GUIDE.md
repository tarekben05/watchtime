# 🚀 Chrome Web Store Deployment Guide

This guide walks you through packaging and publishing **WatchTime Tracker** to the Google Chrome Web Store.

---

## 1. Create the Deployment ZIP Package

To publish to the Chrome Web Store, you need a clean `.zip` archive containing only the extension files (excluding `.git`, READMEs, or temporary files).

You can run this PowerShell command inside the project directory:

```powershell
Compress-Archive -Path manifest.json, background, content, popup, dashboard, options, icons, PRIVACY_POLICY.md -DestinationPath watchtime-tracker-v1.0.0.zip -Force
```

---

## 2. Chrome Web Store Developer Registration

1. Go to the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devcenter).
2. Sign in with your Google account.
3. Pay the one-time \$5 USD developer registration fee if you haven't already.

---

## 3. Upload & Store Listing Details

Click **Add new item** and upload `watchtime-tracker-v1.0.0.zip`.

### Store Listing Metadata:

- **Name**: `WatchTime Tracker - Active & Hidden Tabs`
- **Summary (Short description, max 132 chars)**:
  `Accurately track media watch time across active and hidden background tabs with smart watch time limits, warnings, and analytics.`
- **Category**: `Productivity` or `Workflow & Planning`
- **Language**: `English`

### Description:
```markdown
Take control of your media consumption with WatchTime Tracker!

WatchTime Tracker is a powerful, privacy-first Chrome Extension designed to track your video and audio watch time across both ACTIVE (focused) tabs and HIDDEN (background) tabs.

KEY FEATURES:
⏱️ Dual Active vs Hidden Tab Tracking: Accurately distinguishes between screen-focused watching and background audio/video (YouTube Music, podcasts, streams).
⚠️ Smart Limit & Warning System: Set daily limits for total watch time, background tabs, and continuous viewing (break reminders).
🔔 Multi-Channel Alerts: Desktop notifications, in-page floating warning toasts with +15m Snooze buttons, and gentle audio chimes.
📊 Full Analytics Dashboard: 7-day trend bar charts, focus ratio donut charts, 24-hour activity heatmaps, and platform breakdowns.
🔒 100% Local & Private: Zero data collection. All stats are stored locally on your device with JSON/CSV export options.
```

---

## 4. Privacy Practices Tab (Chrome Web Store Requirement)

When filling out the **Privacy practices** tab in the Developer Dashboard:

1. **Single Purpose**:
   `The extension's single purpose is to track video and media playback time across active and hidden tabs and notify users when self-configured time limits are reached.`
2. **Permission Justifications**:
   - `storage`: "To save user limits and daily playback statistics locally on the device."
   - `alarms`: "To trigger scheduled midnight day rollovers and local data cleanup."
   - `notifications`: "To alert the user when their watch time limit or break reminder threshold is reached."
   - `tabs`: "To determine if a tab playing media is the active tab in focus or running in the background."
   - `scripting`: "To inject media detection scripts into existing open tabs immediately upon extension installation without requiring a page reload."
   - `<all_urls>`: "To detect HTML5 video and audio playback across any website the user visits."
3. **Data Usage Declarations**:
   - Check: *"I certify that this extension does not collect or transmit user data to external servers."*
   - Check: *"User data is stored locally only."*
4. **Privacy Policy URL**:
   Provide a public link to the `PRIVACY_POLICY.md` (e.g. host it on GitHub Pages, GitHub Gist, or Notion).

---

## 5. Visual Assets Required for Submission

Prepare the following graphic assets:
- **Small tile icon**: `128 x 128 px` (Use `icons/icon128.png`)
- **Store Screenshots**: At least 1 screenshot (`1280 x 800 px` or `640 x 400 px` showing the Popup and Dashboard).
- **Marquee Promo Tile** (Optional): `1400 x 560 px` (Useful for getting featured).

---

## 6. Submit for Review

Click **Submit for review**. Chrome Web Store reviews typically take between **24 to 72 hours**.
