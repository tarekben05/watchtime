/**
 * WatchTime Tracker - Options Page Controller
 * Manages configuration, limits, alert channels, and data backup.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Elements - Limits
  const sliderDailyTotal = document.getElementById('slider-daily-total');
  const inputDailyTotal = document.getElementById('input-daily-total');
  const dispDailyTotal = document.getElementById('disp-daily-total');

  const sliderDailyHidden = document.getElementById('slider-daily-hidden');
  const inputDailyHidden = document.getElementById('input-daily-hidden');
  const dispDailyHidden = document.getElementById('disp-daily-hidden');

  const sliderContinuous = document.getElementById('slider-continuous');
  const inputContinuous = document.getElementById('input-continuous');
  const dispContinuous = document.getElementById('disp-continuous');

  const sliderWarnThreshold = document.getElementById('slider-warn-threshold');
  const inputWarnThreshold = document.getElementById('input-warn-threshold');
  const dispWarnThreshold = document.getElementById('disp-warn-threshold');

  // Elements - Domain Limits
  const newDomainInput = document.getElementById('new-domain-input');
  const newDomainLimit = document.getElementById('new-domain-limit');
  const btnAddDomainLimit = document.getElementById('btn-add-domain-limit');
  const domainLimitsTbody = document.getElementById('domain-limits-tbody');

  // Elements - Alerts
  const toggleNotifications = document.getElementById('toggle-notifications');
  const toggleInpageBanner = document.getElementById('toggle-inpage-banner');
  const toggleSound = document.getElementById('toggle-sound');
  const btnTestSound = document.getElementById('btn-test-sound');
  const toggleAutopause = document.getElementById('toggle-autopause');

  // Elements - Badge & Ignored
  const selectBadgeMode = document.getElementById('select-badge-mode');
  const newIgnoredInput = document.getElementById('new-ignored-input');
  const btnAddIgnored = document.getElementById('btn-add-ignored');
  const ignoredTagsContainer = document.getElementById('ignored-tags-container');

  // Elements - Retention & Actions & Data
  const selectRetention = document.getElementById('select-retention');
  const btnSaveSettings = document.getElementById('btn-save-settings');
  const saveToast = document.getElementById('save-toast');
  const btnNavDashboard = document.getElementById('btn-nav-dashboard');
  const btnExportJson = document.getElementById('btn-export-json');
  const btnExportCsv = document.getElementById('btn-export-csv');
  const btnTriggerImport = document.getElementById('btn-trigger-import');
  const importFileInput = document.getElementById('import-file-input');
  const btnClearHistory = document.getElementById('btn-clear-history');

  // In-memory working copy of complex settings
  let currentDomainLimits = {};
  let currentIgnoredDomains = [];

  // Helper: Format minutes into "X mins (Yh Zm)"
  function formatMinDisplay(minutes) {
    if (minutes === 0) return 'Disabled (No Limit)';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0) {
      return `${minutes} mins (${h}h ${m > 0 ? m + 'm' : '00m'})`;
    }
    return `${minutes} mins`;
  }

  // Bind slider and number input pair
  function bindSliderInput(slider, input, displayEl, formatter) {
    const update = (val) => {
      const num = parseInt(val, 10) || 0;
      slider.value = num;
      input.value = num;
      if (displayEl && formatter) {
        displayEl.textContent = formatter(num);
      }
    };

    slider.addEventListener('input', (e) => update(e.target.value));
    input.addEventListener('input', (e) => update(e.target.value));
  }

  bindSliderInput(sliderDailyTotal, inputDailyTotal, dispDailyTotal, formatMinDisplay);
  bindSliderInput(sliderDailyHidden, inputDailyHidden, dispDailyHidden, formatMinDisplay);
  bindSliderInput(sliderContinuous, inputContinuous, dispContinuous, formatMinDisplay);
  bindSliderInput(sliderWarnThreshold, inputWarnThreshold, dispWarnThreshold, (v) => `${v}% of limit`);

  // Render Domain Limits Table
  function renderDomainLimitsTable() {
    const domains = Object.keys(currentDomainLimits);
    if (domains.length === 0) {
      domainLimitsTbody.innerHTML = `
        <tr>
          <td colspan="3" style="text-align: center; color: var(--text-dim); padding: 16px;">
            No site-specific limits added yet.
          </td>
        </tr>
      `;
      return;
    }

    domainLimitsTbody.innerHTML = domains.map(dom => {
      const limit = currentDomainLimits[dom];
      return `
        <tr>
          <td>
            <div style="display: flex; align-items: center; gap: 8px;">
              <img src="https://www.google.com/s2/favicons?domain=${dom}&sz=32" style="width: 14px; height: 14px; border-radius: 3px;" alt="">
              <span style="font-weight: 500;">${dom}</span>
            </div>
          </td>
          <td class="mono">${formatMinDisplay(limit)}</td>
          <td style="text-align: right;">
            <button class="btn-del-icon" data-domain="${dom}" title="Remove Limit">&times;</button>
          </td>
        </tr>
      `;
    }).join('');

    // Attach delete listeners
    domainLimitsTbody.querySelectorAll('.btn-del-icon').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetDom = btn.getAttribute('data-domain');
        delete currentDomainLimits[targetDom];
        renderDomainLimitsTable();
      });
    });
  }

  // Add Domain Limit
  btnAddDomainLimit.addEventListener('click', () => {
    let domain = newDomainInput.value.trim().toLowerCase();
    const limit = parseInt(newDomainLimit.value, 10);

    if (!domain) return;
    if (!limit || limit <= 0) return;

    try {
      if (domain.startsWith('http://') || domain.startsWith('https://')) {
        domain = new URL(domain).hostname;
      }
      if (domain.startsWith('www.')) domain = domain.substring(4);
    } catch (e) {}

    currentDomainLimits[domain] = limit;
    newDomainInput.value = '';
    newDomainLimit.value = '';
    renderDomainLimitsTable();
  });

  // Render Ignored Domains Tags
  function renderIgnoredTags() {
    if (currentIgnoredDomains.length === 0) {
      ignoredTagsContainer.innerHTML = '<span style="color: var(--text-dim); font-size: 11.5px;">No domains currently excluded.</span>';
      return;
    }

    ignoredTagsContainer.innerHTML = currentIgnoredDomains.map(dom => `
      <span class="tag-badge">
        ${dom}
        <span class="tag-del" data-domain="${dom}">&times;</span>
      </span>
    `).join('');

    ignoredTagsContainer.querySelectorAll('.tag-del').forEach(tag => {
      tag.addEventListener('click', () => {
        const dom = tag.getAttribute('data-domain');
        currentIgnoredDomains = currentIgnoredDomains.filter(d => d !== dom);
        renderIgnoredTags();
      });
    });
  }

  // Add Ignored Domain
  btnAddIgnored.addEventListener('click', () => {
    let domain = newIgnoredInput.value.trim().toLowerCase();
    if (!domain) return;
    try {
      if (domain.startsWith('http://') || domain.startsWith('https://')) {
        domain = new URL(domain).hostname;
      }
      if (domain.startsWith('www.')) domain = domain.substring(4);
    } catch (e) {}

    if (!currentIgnoredDomains.includes(domain)) {
      currentIgnoredDomains.push(domain);
      renderIgnoredTags();
    }
    newIgnoredInput.value = '';
  });

  // Synthesize Audio Chime for Test Sound button
  btnTestSound.addEventListener('click', () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.18);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.5);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  });

  // Load Settings from Storage
  async function loadSettings() {
    const res = await chrome.storage.local.get('settings');
    const s = res.settings || {};

    sliderDailyTotal.value = s.dailyTotalLimit ?? 120;
    inputDailyTotal.value = s.dailyTotalLimit ?? 120;
    dispDailyTotal.textContent = formatMinDisplay(s.dailyTotalLimit ?? 120);

    sliderDailyHidden.value = s.dailyHiddenLimit ?? 30;
    inputDailyHidden.value = s.dailyHiddenLimit ?? 30;
    dispDailyHidden.textContent = formatMinDisplay(s.dailyHiddenLimit ?? 30);

    sliderContinuous.value = s.continuousWatchLimit ?? 45;
    inputContinuous.value = s.continuousWatchLimit ?? 45;
    dispContinuous.textContent = formatMinDisplay(s.continuousWatchLimit ?? 45);

    sliderWarnThreshold.value = s.warnThresholdPercent ?? 80;
    inputWarnThreshold.value = s.warnThresholdPercent ?? 80;
    dispWarnThreshold.textContent = `${s.warnThresholdPercent ?? 80}% of limit`;

    toggleNotifications.checked = s.notificationAlerts !== false;
    toggleInpageBanner.checked = s.inPageBanner !== false;
    toggleSound.checked = s.soundAlerts !== false;
    toggleAutopause.checked = !!s.autoPauseOnLimit;

    selectBadgeMode.value = s.badgeDisplay || 'todayTotal';
    if (selectRetention) {
      selectRetention.value = String(s.dataRetentionDays ?? 60);
    }

    currentDomainLimits = { ...(s.domainLimits || {}) };
    currentIgnoredDomains = [...(s.ignoredDomains || [])];

    renderDomainLimitsTable();
    renderIgnoredTags();
  }

  // Save Settings to Storage
  async function saveSettings() {
    const newSettings = {
      dailyTotalLimit: parseInt(inputDailyTotal.value, 10) || 0,
      dailyHiddenLimit: parseInt(inputDailyHidden.value, 10) || 0,
      continuousWatchLimit: parseInt(inputContinuous.value, 10) || 0,
      warnThresholdPercent: parseInt(inputWarnThreshold.value, 10) || 80,
      domainLimits: currentDomainLimits,
      notificationAlerts: toggleNotifications.checked,
      inPageBanner: toggleInpageBanner.checked,
      soundAlerts: toggleSound.checked,
      autoPauseOnLimit: toggleAutopause.checked,
      badgeDisplay: selectBadgeMode.value,
      ignoredDomains: currentIgnoredDomains,
      dataRetentionDays: selectRetention ? parseInt(selectRetention.value, 10) : 60
    };

    const existing = await chrome.storage.local.get('settings');
    const merged = { ...(existing.settings || {}), ...newSettings };

    await chrome.storage.local.set({ settings: merged });

    // Show Toast
    saveToast.classList.remove('hidden');
    setTimeout(() => {
      saveToast.classList.add('hidden');
    }, 3000);
  }

  btnSaveSettings.addEventListener('click', saveSettings);

  // Navigate to Dashboard
  btnNavDashboard.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
  });

  // Export JSON Backup
  btnExportJson.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'GET_ALL_STATS' }, (res) => {
      if (!res) return;
      const dataStr = JSON.stringify(res, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `watchtime-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  });

  // Export CSV Spreadsheet
  if (btnExportCsv) {
    btnExportCsv.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'GET_ALL_STATS' }, (res) => {
        if (!res || !res.allStats) return;
        const allStats = res.allStats;
        const rows = [
          ['Date', 'Domain', 'Active Seconds', 'Hidden Seconds', 'Total Seconds', 'Active (Formatted)', 'Hidden (Formatted)', 'Total (Formatted)']
        ];

        Object.keys(allStats).sort().forEach(dateStr => {
          const day = allStats[dateStr];
          if (day.domains && Object.keys(day.domains).length > 0) {
            Object.entries(day.domains).forEach(([dom, info]) => {
              rows.push([
                dateStr,
                dom,
                info.active || 0,
                info.hidden || 0,
                info.total || 0,
                formatMinDisplay(Math.round((info.active || 0) / 60)),
                formatMinDisplay(Math.round((info.hidden || 0) / 60)),
                formatMinDisplay(Math.round((info.total || 0) / 60))
              ]);
            });
          } else if (day.totalSeconds > 0) {
            rows.push([
              dateStr,
              'All Domains',
              day.activeSeconds || 0,
              day.hiddenSeconds || 0,
              day.totalSeconds || 0,
              formatMinDisplay(Math.round((day.activeSeconds || 0) / 60)),
              formatMinDisplay(Math.round((day.hiddenSeconds || 0) / 60)),
              formatMinDisplay(Math.round((day.totalSeconds || 0) / 60))
            ]);
          }
        });

        const csvContent = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `watchtime-tracker-report-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      });
    });
  }

  // Import JSON Backup
  btnTriggerImport.addEventListener('click', () => {
    importFileInput.click();
  });

  importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed.allStats || parsed.settings) {
          chrome.runtime.sendMessage({
            type: 'IMPORT_DATA',
            importedStats: parsed.allStats,
            importedSettings: parsed.settings
          }, (response) => {
            if (response?.status === 'success') {
              alert('Data successfully imported!');
              loadSettings();
            } else {
              alert('Error importing data: ' + (response?.message || 'Unknown error'));
            }
          });
        } else {
          alert('Invalid backup file format.');
        }
      } catch (err) {
        alert('Failed to parse JSON file: ' + err.message);
      }
    };
    reader.readAsText(file);
  });

  // Clear All Data
  btnClearHistory.addEventListener('click', () => {
    if (confirm('Are you sure you want to permanently delete all tracking history? This action cannot be undone.')) {
      chrome.runtime.sendMessage({ type: 'CLEAR_ALL_DATA' }, () => {
        alert('All tracking history has been cleared.');
      });
    }
  });

  // Initial Load
  await loadSettings();
});
