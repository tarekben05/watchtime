# ⏱️ WatchTime Tracker - Chrome Extension (Manifest V3)

A minimalist, privacy-first Chrome Extension designed to track media watch time across **Active (focused)** and **Hidden (background)** tabs with customizable limits, warnings, and analytics.

---

## 🌟 Key Features

1. **Dual Active & Hidden Tab Tracking**:
   - **Active Watch Time**: Screen time when you are actively focused on the tab watching video/audio.
   - **Hidden Tab Watch Time**: Media playing in background tabs (e.g. YouTube Music, podcasts, livestreams) or minimized windows.
   - **Instant Injection**: Automatically begins tracking open tabs immediately without requiring a page reload.
   - **Multi-Tab Clock Time Aggregation**: Calculates true human watch time ($1\text{s} = 1\text{s}$) even when multiple streams play simultaneously.

2. **Watch Time Limit & Smart Warning System**:
   - **Daily Total Limit**: Set a maximum daily watch time (e.g. 2 hours).
   - **Hidden Tab Limit**: Cap background tab media consumption (e.g. 30 minutes).
   - **Continuous Watch Break Reminders**: Alert yourself to take a break after uninterrupted watching.
   - **Site-Specific Limits**: Configure per-domain caps (e.g. max 60 mins on YouTube).
   - **Multi-Channel Warnings**: Desktop notifications, in-page floating toast banner with **+15m Snooze** and **Dismiss**, Web Audio chime, and toolbar badge counters.

3. **Minimalist & High-Contrast Interface**:
   - Clean monochrome palette (`#09090b`), SF Mono tabular numerals, and zero AI-style clutter.
   - **Popup**: Monospace digital clock (`00:00:00`), live session indicators, and top sites list.
   - **Analytics Dashboard**: 7-day stacked bar chart, focus ratio split, 24-hour activity grid, and platform breakdown table.
   - **Settings Panel**: Sliders, domain limits table, audio test, and data retention management.

4. **100% Local & Privacy-First**:
   - Zero telemetry, zero analytics tracking, 100% local storage.
   - JSON backup import/export & CSV spreadsheet export.

---

## 🚀 Installation (Load Unpacked)

1. Open Google Chrome and go to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** (top-left).
4. Select the project root directory:
   ```
   c:\Users\PC-Service\Documents\vs studio proj\watch tracker
   ```
5. Pin the extension to your toolbar for quick access.

---

## 📁 Project Structure

```
watch-tracker/
├── manifest.json              # Chrome Manifest V3 configuration
├── icons/                     # Extension icons (16, 32, 48, 128 px)
├── background/
│   └── background.js          # Service worker: Tab focus state, tracking aggregation, alarms & limits
├── content/
│   ├── content.js             # Media observer, DOM mutations, auto-injection & in-page banners
│   └── content.css            # Styles for in-page warning toast
├── popup/
│   ├── popup.html             # Minimalist popup interface
│   ├── popup.css              # Obsidian high-contrast styling
│   └── popup.js               # Live polling & UI logic
├── dashboard/
│   ├── dashboard.html         # Full analytics dashboard
│   ├── dashboard.css          # Minimalist dashboard layout
│   └── dashboard.js           # Historical data calculations, CSV export & charts
├── options/
│   ├── options.html           # Settings & Limit configuration page
│   ├── options.css            # Linear/Apple-inspired settings style
│   └── options.js             # Limits, sound testing, data retention, JSON/CSV export
├── PRIVACY_POLICY.md          # 100% local-first privacy policy
├── DEPLOYMENT_GUIDE.md        # Chrome Web Store submission guide
└── .gitignore                 # Excluded binary files
```

---

## 📄 License
MIT License. Free for personal and commercial use.
