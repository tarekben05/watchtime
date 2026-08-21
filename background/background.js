/**
 * WatchTime Tracker - Background Service Worker
 * Manages active & hidden tab media tracking, limit warnings, storage retention, and user privacy.
 */

// Default settings
const DEFAULT_SETTINGS = {
  dailyTotalLimit: 120,       // minutes (0 = disabled)
  dailyHiddenLimit: 30,       // minutes (0 = disabled)
  continuousWatchLimit: 45,   // minutes (0 = disabled, break reminder)
  domainLimits: {
    'youtube.com': 60,
    'twitch.tv': 45,
    'netflix.com': 90
  },
  warnThresholdPercent: 80,   // % of limit to trigger early warning
  soundAlerts: true,
  notificationAlerts: true,
  inPageBanner: true,
  autoPauseOnLimit: false,
  badgeDisplay: 'todayTotal', // 'todayTotal' | 'active' | 'hidden' | 'remaining' | 'off'
  trackingPaused: false,
  ignoredDomains: ['meet.google.com', 'zoom.us', 'teams.microsoft.com'],
  dataRetentionDays: 60       // days to keep historical logs (0 = forever)
};

// In-memory active playback registry: tabId -> playback info
const activeMediaTabs = new Map();

// Window focus state
let focusedWindowActiveTabId = null;

// Warnings triggered today to prevent duplicate spam
const triggeredWarningsToday = new Set();
let snoozedUntil = {}; // warningKey -> timestamp ms
let continuousWatchStartTime = null;
let lastActivePlaybackTime = 0;

// Helper: Get today's date string YYYY-MM-DD
function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper: Format seconds to HH:MM:SS or MM:SS or SS
function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}h ${m}m ${sec}s`;
  }
  if (m > 0) {
    return `${m}m ${sec}s`;
  }
  return `${sec}s`;
}

// Helper: Format seconds for badge (e.g. 1h20, 45m, 15s)
function formatBadgeTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}h${m > 0 ? m : ''}`;
  }
  if (m > 0) {
    return `${m}m`;
  }
  return `${sec}s`;
}

// Helper: Parse root domain cleanly
function extractDomain(url) {
  try {
    if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
      return null;
    }
    const parsed = new URL(url);
    let host = parsed.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.substring(4);
    return host;
  } catch (e) {
    return null;
  }
}

// Storage helpers
async function getSettings() {
  const result = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(result.settings || {}) };
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}

async function getDayStats(dateStr = getTodayDateString()) {
  const key = `stats_${dateStr}`;
  const result = await chrome.storage.local.get(key);
  if (result[key]) {
    return result[key];
  }
  // Initialize new day structure
  const initial = {
    date: dateStr,
    totalSeconds: 0,
    activeSeconds: 0,
    hiddenSeconds: 0,
    domains: {},
    hourly: {}
  };
  for (let i = 0; i < 24; i++) {
    const hStr = String(i).padStart(2, '0');
    initial.hourly[hStr] = { total: 0, active: 0, hidden: 0 };
  }
  return initial;
}

async function saveDayStats(stats, dateStr = getTodayDateString()) {
  const key = `stats_${dateStr}`;
  await chrome.storage.local.set({ [key]: stats });

  // Update date index
  const indexRes = await chrome.storage.local.get('stats_dates');
  const dates = indexRes.stats_dates || [];
  if (!dates.includes(dateStr)) {
    dates.push(dateStr);
    dates.sort();
    await chrome.storage.local.set({ stats_dates: dates });
  }
}

// Automatic Data Retention Management (Prunes old records beyond user's retention threshold)
async function pruneOldData() {
  const settings = await getSettings();
  const retentionDays = settings.dataRetentionDays || 60;
  if (retentionDays <= 0) return; // 0 = Keep forever

  const indexRes = await chrome.storage.local.get('stats_dates');
  const dates = indexRes.stats_dates || [];
  if (dates.length <= retentionDays) return;

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
  const cutoffStr = cutoffDate.toISOString().slice(0, 10);

  const keptDates = [];
  const keysToRemove = [];

  dates.forEach(d => {
    if (d < cutoffStr) {
      keysToRemove.push(`stats_${d}`);
    } else {
      keptDates.push(d);
    }
  });

  if (keysToRemove.length > 0) {
    await chrome.storage.local.remove(keysToRemove);
    await chrome.storage.local.set({ stats_dates: keptDates });
  }
}

// Evaluate whether a tab is actively in focus or running in a hidden background tab
async function getTabState(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab) return 'hidden';

    // 1. If tab is not the selected/active tab in its window -> it is a background tab
    if (!tab.active) {
      return 'hidden';
    }

    // 2. Check window state (if window is minimized to taskbar -> hidden)
    const win = await chrome.windows.get(tab.windowId);
    if (!win || win.state === 'minimized') {
      return 'hidden';
    }

    // Tab is active in a visible window -> ACTIVE!
    return 'active';
  } catch (e) {
    return 'hidden';
  }
}

// Process 1 second of real-world user watch time across all playing tabs
async function processPlaybackTick() {
  if (activeMediaTabs.size === 0) return;

  const settings = await getSettings();
  if (settings.trackingPaused) return;

  const now = Date.now();
  const validPlayingTabs = [];

  for (const [tabId, tabData] of activeMediaTabs.entries()) {
    // Drop stopped or dead playback
    if (!tabData.isPlaying || (now - tabData.lastHeartbeat > 3000)) {
      activeMediaTabs.delete(tabId);
      continue;
    }

    const state = await getTabState(tabId);
    validPlayingTabs.push({ tabId, tabData, state });
  }

  if (validPlayingTabs.length === 0) return;

  // Unified Rule: If ANY video is on an active focused tab, count 1 second of Active time.
  // Otherwise (all playing tabs are background tabs), count 1 second of Hidden/Background time.
  const hasActivePlayingTab = validPlayingTabs.some(t => t.state === 'active');
  const isHidden = !hasActivePlayingTab;

  const todayStr = getTodayDateString();
  const dayStats = await getDayStats(todayStr);
  const hourStr = String(new Date().getHours()).padStart(2, '0');

  // Increment Global Human Watch Time by exactly 1 second
  dayStats.totalSeconds = (dayStats.totalSeconds || 0) + 1;
  if (hasActivePlayingTab) {
    dayStats.activeSeconds = (dayStats.activeSeconds || 0) + 1;
  } else {
    dayStats.hiddenSeconds = (dayStats.hiddenSeconds || 0) + 1;
  }

  // Increment Hourly Breakdown
  if (!dayStats.hourly[hourStr]) {
    dayStats.hourly[hourStr] = { total: 0, active: 0, hidden: 0 };
  }
  dayStats.hourly[hourStr].total = (dayStats.hourly[hourStr].total || 0) + 1;
  if (hasActivePlayingTab) {
    dayStats.hourly[hourStr].active = (dayStats.hourly[hourStr].active || 0) + 1;
  } else {
    dayStats.hourly[hourStr].hidden = (dayStats.hourly[hourStr].hidden || 0) + 1;
  }

  // Increment Domain Breakdown for each active platform
  const processedDomains = new Set();
  for (const { tabData, state } of validPlayingTabs) {
    const domain = tabData.domain;
    if (!domain || (settings.ignoredDomains && settings.ignoredDomains.includes(domain))) {
      continue;
    }
    if (processedDomains.has(domain)) continue;
    processedDomains.add(domain);

    const isVideo = tabData.mediaType === 'video';
    if (!dayStats.domains[domain]) {
      dayStats.domains[domain] = {
        total: 0,
        active: 0,
        hidden: 0,
        title: tabData.title || domain,
        icon: `https://www.google.com/s2/favicons?domain=${domain}&sz=32`,
        isVideo: isVideo
      };
    }
    dayStats.domains[domain].total = (dayStats.domains[domain].total || 0) + 1;
    if (state === 'active') {
      dayStats.domains[domain].active = (dayStats.domains[domain].active || 0) + 1;
    } else {
      dayStats.domains[domain].hidden = (dayStats.domains[domain].hidden || 0) + 1;
    }
    if (tabData.title) {
      dayStats.domains[domain].title = tabData.title;
    }
  }

  await saveDayStats(dayStats, todayStr);

  // Update Continuous Watch Tracker
  if (!continuousWatchStartTime || (now - lastActivePlaybackTime > 60000)) {
    continuousWatchStartTime = now;
  }
  lastActivePlaybackTime = now;

  // Check Watch Time Limits & Warnings
  const primaryTab = validPlayingTabs.find(t => t.state === 'active') || validPlayingTabs[0];
  checkLimitsAndWarn(dayStats, settings, primaryTab.tabData.domain, primaryTab.tabId, isHidden);

  // Update Extension Icon Badge
  updateBadge(dayStats, settings);
}

// Evaluate limits and dispatch warnings
async function checkLimitsAndWarn(dayStats, settings, currentDomain, currentTabId, isHidden) {
  const now = Date.now();

  // 1. Daily Total Limit
  if (settings.dailyTotalLimit > 0) {
    const limitSec = settings.dailyTotalLimit * 60;
    const warnSec = Math.floor(limitSec * ((settings.warnThresholdPercent || 80) / 100));

    // Warn threshold
    const warnKey = `daily_total_warn_${getTodayDateString()}`;
    if (dayStats.totalSeconds >= warnSec && dayStats.totalSeconds < limitSec) {
      if (!triggeredWarningsToday.has(warnKey) && (!snoozedUntil[warnKey] || now > snoozedUntil[warnKey])) {
        triggeredWarningsToday.add(warnKey);
        triggerWarning({
          id: warnKey,
          type: 'APPROACHING_LIMIT',
          title: `⚠️ ${settings.warnThresholdPercent}% of Daily Watch Limit Reached`,
          message: `You have watched ${formatDuration(dayStats.totalSeconds)} of your ${settings.dailyTotalLimit}m daily limit.`,
          tabId: currentTabId,
          percent: Math.round((dayStats.totalSeconds / limitSec) * 100),
          remaining: limitSec - dayStats.totalSeconds,
          isExceeded: false
        }, settings);
      }
    }

    // Exceeded threshold
    const limitKey = `daily_total_limit_${getTodayDateString()}`;
    if (dayStats.totalSeconds >= limitSec) {
      if (!triggeredWarningsToday.has(limitKey) && (!snoozedUntil[limitKey] || now > snoozedUntil[limitKey])) {
        triggeredWarningsToday.add(limitKey);
        triggerWarning({
          id: limitKey,
          type: 'LIMIT_EXCEEDED',
          title: `🛑 Daily Watch Limit Reached! (${settings.dailyTotalLimit}m)`,
          message: `You have reached your daily watch limit of ${formatDuration(limitSec)}. Time to take a rest!`,
          tabId: currentTabId,
          percent: 100,
          remaining: 0,
          isExceeded: true,
          forcePause: settings.autoPauseOnLimit
        }, settings);
      }
    }
  }

  // 2. Daily Hidden/Background Tab Limit
  if (settings.dailyHiddenLimit > 0) {
    const hiddenLimitSec = settings.dailyHiddenLimit * 60;
    const hiddenLimitKey = `daily_hidden_limit_${getTodayDateString()}`;

    if (dayStats.hiddenSeconds >= hiddenLimitSec) {
      if (!triggeredWarningsToday.has(hiddenLimitKey) && (!snoozedUntil[hiddenLimitKey] || now > snoozedUntil[hiddenLimitKey])) {
        triggeredWarningsToday.add(hiddenLimitKey);
        triggerWarning({
          id: hiddenLimitKey,
          type: 'HIDDEN_LIMIT_EXCEEDED',
          title: `🙈 Background Tab Watch Limit Reached!`,
          message: `You've spent ${formatDuration(dayStats.hiddenSeconds)} listening/watching in hidden background tabs.`,
          tabId: currentTabId,
          percent: 100,
          remaining: 0,
          isExceeded: true,
          forcePause: settings.autoPauseOnLimit
        }, settings);
      }
    }
  }

  // 3. Domain Specific Limit
  if (settings.domainLimits && settings.domainLimits[currentDomain]) {
    const domLimitMin = settings.domainLimits[currentDomain];
    const domLimitSec = domLimitMin * 60;
    const domStats = dayStats.domains[currentDomain];

    if (domStats && domStats.total >= domLimitSec) {
      const domKey = `domain_limit_${currentDomain}_${getTodayDateString()}`;
      if (!triggeredWarningsToday.has(domKey) && (!snoozedUntil[domKey] || now > snoozedUntil[domKey])) {
        triggeredWarningsToday.add(domKey);
        triggerWarning({
          id: domKey,
          type: 'DOMAIN_LIMIT_EXCEEDED',
          title: `⏱️ Limit Reached on ${currentDomain}`,
          message: `You reached your ${domLimitMin}m limit on ${currentDomain} (${formatDuration(domStats.total)}).`,
          tabId: currentTabId,
          domain: currentDomain,
          percent: 100,
          remaining: 0,
          isExceeded: true,
          forcePause: settings.autoPauseOnLimit
        }, settings);
      }
    }
  }

  // 4. Continuous Watch Break Reminder
  if (settings.continuousWatchLimit > 0 && continuousWatchStartTime) {
    const continuousSeconds = Math.floor((now - continuousWatchStartTime) / 1000);
    const breakLimitSec = settings.continuousWatchLimit * 60;

    if (continuousSeconds >= breakLimitSec) {
      const breakKey = `break_reminder_${Math.floor(now / (breakLimitSec * 1000))}`;
      if (!triggeredWarningsToday.has(breakKey) && (!snoozedUntil[breakKey] || now > snoozedUntil[breakKey])) {
        triggeredWarningsToday.add(breakKey);
        triggerWarning({
          id: breakKey,
          type: 'BREAK_REMINDER',
          title: `☕ Time for a Quick Break!`,
          message: `You've been watching continuously for ${formatDuration(continuousSeconds)}. Rest your eyes for 5 minutes!`,
          tabId: currentTabId,
          percent: 100,
          remaining: 0,
          isExceeded: false
        }, settings);
        continuousWatchStartTime = now;
      }
    }
  }
}

// Trigger warning across enabled channels
async function triggerWarning(warningData, settings) {
  // 1. Chrome System Notification
  if (settings.notificationAlerts && chrome.notifications) {
    const notifOptions = {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: warningData.title,
      message: warningData.message,
      priority: 2,
      requireInteraction: warningData.isExceeded
    };
    chrome.notifications.create(warningData.id, notifOptions);
  }

  // 2. In-Page Warning Banner & Audio Chime
  const targetTabs = [];
  if (warningData.tabId && activeMediaTabs.has(warningData.tabId)) {
    targetTabs.push(warningData.tabId);
  } else {
    for (const [tId] of activeMediaTabs.entries()) {
      targetTabs.push(tId);
    }
  }

  for (const tId of targetTabs) {
    try {
      if (settings.inPageBanner) {
        chrome.tabs.sendMessage(tId, {
          type: 'SHOW_WARNING_BANNER',
          warning: warningData,
          settings: {
            soundAlerts: settings.soundAlerts,
            autoPause: warningData.forcePause
          }
        }).catch(() => {});
      } else if (settings.soundAlerts) {
        chrome.tabs.sendMessage(tId, {
          type: 'PLAY_AUDIO_CHIME',
          isExceeded: warningData.isExceeded
        }).catch(() => {});
      }
    } catch (e) {}
  }
}

// Update Extension Icon Badge
async function updateBadge(dayStats, settings) {
  if (!chrome.action) return;

  if (settings.badgeDisplay === 'off') {
    chrome.action.setBadgeText({ text: '' });
    return;
  }

  let secondsToShow = 0;
  if (settings.badgeDisplay === 'active') {
    secondsToShow = dayStats.activeSeconds || 0;
  } else if (settings.badgeDisplay === 'hidden') {
    secondsToShow = dayStats.hiddenSeconds || 0;
  } else if (settings.badgeDisplay === 'remaining' && settings.dailyTotalLimit > 0) {
    const limitSec = settings.dailyTotalLimit * 60;
    secondsToShow = Math.max(0, limitSec - (dayStats.totalSeconds || 0));
  } else {
    secondsToShow = dayStats.totalSeconds || 0;
  }

  const badgeText = formatBadgeTime(secondsToShow);
  chrome.action.setBadgeText({ text: badgeText });

  let badgeColor = '#6366f1';
  if (settings.dailyTotalLimit > 0) {
    const limitSec = settings.dailyTotalLimit * 60;
    const ratio = (dayStats.totalSeconds || 0) / limitSec;
    if (ratio >= 1.0) {
      badgeColor = '#ef4444';
    } else if (ratio >= ((settings.warnThresholdPercent || 80) / 100)) {
      badgeColor = '#f59e0b';
    } else {
      badgeColor = '#10b981';
    }
  }
  chrome.action.setBadgeBackgroundColor({ color: badgeColor });
}

// Track active tab in the user's primary browser window
async function refreshFocusState() {
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (activeTab) {
      focusedWindowActiveTabId = activeTab.id;
    }
  } catch (e) {}
}

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Minimized or lost focus
  } else {
    try {
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      if (tab) focusedWindowActiveTabId = tab.id;
    } catch (e) {}
  }
});

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  focusedWindowActiveTabId = activeInfo.tabId;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  activeMediaTabs.delete(tabId);
});

// Periodic heartbeat ticker (runs every 1 second)
setInterval(async () => {
  await processPlaybackTick();
}, 1000);

// Message Handler from Content Scripts, Popup, Dashboard, and Options
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  if (message.type === 'HEARTBEAT_MEDIA_STATE') {
    const { isPlaying, title, url, documentHidden, mediaType, mediaCount, currentTime, duration } = message;
    const domain = extractDomain(url || sender.tab?.url || '');

    if (!domain) {
      if (tabId) activeMediaTabs.delete(tabId);
      sendResponse({ status: 'ignored' });
      return true;
    }

    if (isPlaying && tabId) {
      activeMediaTabs.set(tabId, {
        tabId,
        title: title || sender.tab?.title || domain,
        url: url || sender.tab?.url || '',
        domain,
        documentHidden: !!documentHidden,
        mediaType: mediaType || 'video',
        mediaCount: mediaCount || 1,
        currentTime: currentTime || 0,
        duration: duration || 0,
        isPlaying: true,
        lastHeartbeat: Date.now()
      });
    } else if (tabId) {
      activeMediaTabs.delete(tabId);
    }
    sendResponse({ status: 'ok' });
    return true;
  }

  if (message.type === 'GET_LIVE_STATE') {
    (async () => {
      const todayStr = getTodayDateString();
      const dayStats = await getDayStats(todayStr);
      const settings = await getSettings();

      const activeSessions = [];
      const now = Date.now();

      for (const [tId, tData] of activeMediaTabs.entries()) {
        if (tData.isPlaying && (now - tData.lastHeartbeat <= 3000)) {
          const status = await getTabState(tId);
          activeSessions.push({
            tabId: tId,
            domain: tData.domain,
            title: tData.title,
            url: tData.url,
            mediaType: tData.mediaType,
            status: status
          });
        }
      }

      sendResponse({
        dayStats,
        settings,
        activeSessions,
        isTracking: !settings.trackingPaused
      });
    })();
    return true;
  }

  if (message.type === 'TOGGLE_TRACKING') {
    (async () => {
      const settings = await getSettings();
      settings.trackingPaused = !settings.trackingPaused;
      await saveSettings(settings);
      sendResponse({ trackingPaused: settings.trackingPaused });
    })();
    return true;
  }

  if (message.type === 'SNOOZE_WARNING') {
    const { warningId, minutes = 15 } = message;
    snoozedUntil[warningId] = Date.now() + (minutes * 60 * 1000);
    sendResponse({ status: 'snoozed', until: snoozedUntil[warningId] });
    return true;
  }

  if (message.type === 'GET_ALL_STATS') {
    (async () => {
      const indexRes = await chrome.storage.local.get('stats_dates');
      const dates = indexRes.stats_dates || [getTodayDateString()];
      const allStats = {};
      for (const d of dates) {
        allStats[d] = await getDayStats(d);
      }
      const settings = await getSettings();
      sendResponse({ allStats, settings, dates });
    })();
    return true;
  }

  if (message.type === 'CLEAR_ALL_DATA') {
    (async () => {
      const indexRes = await chrome.storage.local.get('stats_dates');
      const dates = indexRes.stats_dates || [];
      const keysToRemove = dates.map(d => `stats_${d}`);
      keysToRemove.push('stats_dates');
      await chrome.storage.local.remove(keysToRemove);
      activeMediaTabs.clear();
      triggeredWarningsToday.clear();
      sendResponse({ status: 'cleared' });
    })();
    return true;
  }

  if (message.type === 'IMPORT_DATA') {
    (async () => {
      try {
        const { importedStats, importedSettings } = message;
        if (importedStats) {
          const dates = Object.keys(importedStats);
          for (const d of dates) {
            await saveDayStats(importedStats[d], d);
          }
        }
        if (importedSettings) {
          await saveSettings(importedSettings);
        }
        sendResponse({ status: 'success' });
      } catch (err) {
        sendResponse({ status: 'error', message: err.message });
      }
    })();
    return true;
  }
});

// Periodic maintenance & cleanup
chrome.alarms.create('daily_maintenance', { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'daily_maintenance') {
    triggeredWarningsToday.clear();
    pruneOldData();
  }
});

// Automatically inject content scripts into all already-open tabs on extension load/startup/install
async function injectContentScriptsIntoExistingTabs() {
  try {
    if (!chrome.scripting) return;
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*', 'file://*/*'] });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ['content/content.js']
        });
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ['content/content.css']
        }).catch(() => {});
      } catch (e) {
        // Tab might be restricted (e.g. Chrome Web Store or internal pages)
      }
    }
  } catch (err) {
    console.warn('Auto script injection error:', err);
  }
}

// Initialize on install
chrome.runtime.onInstalled.addListener(async (details) => {
  const currentSettings = await chrome.storage.local.get('settings');
  if (!currentSettings.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  const todayStr = getTodayDateString();
  const dayStats = await getDayStats(todayStr);
  await saveDayStats(dayStats, todayStr);
  await pruneOldData();
  updateBadge(dayStats, DEFAULT_SETTINGS);

  // Auto-inject into all tabs that were already open
  await injectContentScriptsIntoExistingTabs();
});

// Initialize on browser startup
chrome.runtime.onStartup.addListener(async () => {
  await injectContentScriptsIntoExistingTabs();
});

// Immediate injection on service worker wake
injectContentScriptsIntoExistingTabs();
