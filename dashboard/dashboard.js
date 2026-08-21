/**
 * WatchTime Tracker - Minimalist Analytics Dashboard Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
  const filterButtons = document.querySelectorAll('.filter-btn');
  const btnExportCsv = document.getElementById('btn-export-csv');
  const btnOpenSettings = document.getElementById('btn-open-settings');
  const domainSearchInput = document.getElementById('domain-search-input');

  const valTotalTime = document.getElementById('val-total-time');
  const subTotalTime = document.getElementById('sub-total-time');
  const valActiveTime = document.getElementById('val-active-time');
  const subActivePercent = document.getElementById('sub-active-percent');
  const valHiddenTime = document.getElementById('val-hidden-time');
  const subHiddenPercent = document.getElementById('sub-hidden-percent');
  const valTopPlatform = document.getElementById('val-top-platform');
  const subTopPlatformTime = document.getElementById('sub-top-platform-time');

  const barChartContainer = document.getElementById('bar-chart-container');
  const ratioActivePct = document.getElementById('ratio-active-pct');
  const ratioHiddenPct = document.getElementById('ratio-hidden-pct');
  const ratioBarActive = document.getElementById('ratio-bar-active');
  const ratioBarHidden = document.getElementById('ratio-bar-hidden');
  const donutActiveTime = document.getElementById('donut-active-time');
  const donutHiddenTime = document.getElementById('donut-hidden-time');
  const hourlyBarsContainer = document.getElementById('hourly-bars-container');
  const domainsTableTbody = document.getElementById('domains-table-tbody');

  let currentRange = 'today';
  let allStatsCache = {};
  let allDatesCache = [];
  let pollInterval = null;

  function formatShort(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}h ${m}m ${sec}s`;
    if (m > 0) return `${m}m ${sec}s`;
    return `${sec}s`;
  }

  function formatPrecise(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}h ${m}m ${sec}s`;
    return `${m}m ${sec}s`;
  }

  function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getPastDateString(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getSelectedDates(range) {
    const today = getTodayDateString();
    const yesterday = getPastDateString(1);

    if (range === 'today') return [today];
    if (range === 'yesterday') return [yesterday];

    if (range === '7days') {
      const dates = [];
      for (let i = 0; i < 7; i++) dates.push(getPastDateString(i));
      return dates;
    }

    if (range === '30days') {
      const dates = [];
      for (let i = 0; i < 30; i++) dates.push(getPastDateString(i));
      return dates;
    }

    return allDatesCache.length > 0 ? allDatesCache : [today];
  }

  function aggregateStats(dates) {
    let totalSeconds = 0;
    let activeSeconds = 0;
    let hiddenSeconds = 0;
    const domainsAgg = {};
    const hourlyAgg = {};

    for (let i = 0; i < 24; i++) {
      const hStr = String(i).padStart(2, '0');
      hourlyAgg[hStr] = { total: 0, active: 0, hidden: 0 };
    }

    dates.forEach(dateStr => {
      const dayData = allStatsCache[dateStr];
      if (!dayData) return;

      totalSeconds += dayData.totalSeconds || 0;
      activeSeconds += dayData.activeSeconds || 0;
      hiddenSeconds += dayData.hiddenSeconds || 0;

      if (dayData.domains) {
        Object.entries(dayData.domains).forEach(([dom, info]) => {
          if (!domainsAgg[dom]) {
            domainsAgg[dom] = {
              domain: dom,
              title: info.title || dom,
              total: 0,
              active: 0,
              hidden: 0,
              icon: info.icon || `https://www.google.com/s2/favicons?domain=${dom}&sz=32`
            };
          }
          domainsAgg[dom].total += info.total || 0;
          domainsAgg[dom].active += info.active || 0;
          domainsAgg[dom].hidden += info.hidden || 0;
        });
      }

      if (dayData.hourly) {
        Object.entries(dayData.hourly).forEach(([h, hInfo]) => {
          if (hourlyAgg[h]) {
            hourlyAgg[h].total += hInfo.total || 0;
            hourlyAgg[h].active += hInfo.active || 0;
            hourlyAgg[h].hidden += hInfo.hidden || 0;
          }
        });
      }
    });

    return { totalSeconds, activeSeconds, hiddenSeconds, domainsAgg, hourlyAgg };
  }

  function renderMetrics(agg, daysCount) {
    valTotalTime.textContent = formatShort(agg.totalSeconds);
    subTotalTime.textContent = `${daysCount} day${daysCount > 1 ? 's' : ''}`;

    valActiveTime.textContent = formatShort(agg.activeSeconds);
    const actPct = agg.totalSeconds > 0 ? Math.round((agg.activeSeconds / agg.totalSeconds) * 100) : 0;
    subActivePercent.textContent = `${actPct}% of total`;

    valHiddenTime.textContent = formatShort(agg.hiddenSeconds);
    const hidPct = agg.totalSeconds > 0 ? Math.round((agg.hiddenSeconds / agg.totalSeconds) * 100) : 0;
    subHiddenPercent.textContent = `${hidPct}% of total`;

    const domList = Object.values(agg.domainsAgg).sort((a, b) => b.total - a.total);
    if (domList.length > 0 && domList[0].total > 0) {
      valTopPlatform.textContent = domList[0].domain;
      subTopPlatformTime.textContent = `${formatShort(domList[0].total)}`;
    } else {
      valTopPlatform.textContent = '—';
      subTopPlatformTime.textContent = '0m';
    }
  }

  function renderTrendBarChart() {
    const past7Days = [];
    for (let i = 6; i >= 0; i--) {
      past7Days.push(getPastDateString(i));
    }

    let maxDayTotal = 1;
    const dayStatsList = past7Days.map(dateStr => {
      const data = allStatsCache[dateStr] || { totalSeconds: 0, activeSeconds: 0, hiddenSeconds: 0 };
      if (data.totalSeconds > maxDayTotal) maxDayTotal = data.totalSeconds;
      return { dateStr, ...data };
    });

    barChartContainer.innerHTML = dayStatsList.map(item => {
      const d = new Date(item.dateStr);
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const actHeight = maxDayTotal > 0 ? (item.activeSeconds / maxDayTotal) * 100 : 0;
      const hidHeight = maxDayTotal > 0 ? (item.hiddenSeconds / maxDayTotal) * 100 : 0;

      return `
        <div class="bar-col">
          <div class="bar-stack" title="${item.dateStr}: ${formatShort(item.totalSeconds)}">
            <div class="seg-act" style="height: ${actHeight}%;"></div>
            <div class="seg-hid" style="height: ${hidHeight}%;"></div>
          </div>
          <span class="bar-date">${dayName}</span>
          <span class="bar-val">${formatShort(item.totalSeconds)}</span>
        </div>
      `;
    }).join('');
  }

  function renderRatio(agg) {
    const total = agg.totalSeconds || 0;
    const active = agg.activeSeconds || 0;
    const hidden = agg.hiddenSeconds || 0;

    const actPct = total > 0 ? Math.round((active / total) * 100) : 50;
    const hidPct = total > 0 ? 100 - actPct : 50;

    ratioActivePct.textContent = `${total > 0 ? actPct : 0}%`;
    ratioHiddenPct.textContent = `${total > 0 ? hidPct : 0}%`;

    ratioBarActive.style.width = `${actPct}%`;
    ratioBarHidden.style.width = `${hidPct}%`;

    donutActiveTime.textContent = formatPrecise(active);
    donutHiddenTime.textContent = formatPrecise(hidden);
  }

  function renderHourly(hourlyAgg) {
    let maxHourTotal = 1;
    for (let i = 0; i < 24; i++) {
      const hStr = String(i).padStart(2, '0');
      const hTotal = hourlyAgg[hStr]?.total || 0;
      if (hTotal > maxHourTotal) maxHourTotal = hTotal;
    }

    let html = '';
    for (let i = 0; i < 24; i++) {
      const hStr = String(i).padStart(2, '0');
      const info = hourlyAgg[hStr] || { total: 0 };
      const heightPct = Math.max(3, (info.total / maxHourTotal) * 100);
      const isQuarter = i % 4 === 0;

      html += `
        <div class="hour-item" title="${hStr}:00 - ${formatShort(info.total)}">
          <div class="hour-fill" style="height: ${heightPct}%;"></div>
          <span class="hour-txt">${isQuarter ? hStr : ''}</span>
        </div>
      `;
    }
    hourlyBarsContainer.innerHTML = html;
  }

  function renderDomainsTable(domainsAgg, totalWatchSeconds, searchTerm = '') {
    const list = Object.values(domainsAgg)
      .filter(item => !searchTerm || item.domain.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => b.total - a.total);

    if (list.length === 0) {
      domainsTableTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-dim); padding: 24px;">
            No platform activity recorded
          </td>
        </tr>
      `;
      return;
    }

    domainsTableTbody.innerHTML = list.map(item => {
      const sharePct = totalWatchSeconds > 0 ? Math.round((item.total / totalWatchSeconds) * 100) : 0;
      return `
        <tr>
          <td>
            <div class="site-cell">
              <img class="site-icon" src="${item.icon}" alt="">
              <span class="site-name">${item.domain}</span>
            </div>
          </td>
          <td class="mono">${formatPrecise(item.active)}</td>
          <td class="mono" style="color: var(--hidden-color);">${formatPrecise(item.hidden)}</td>
          <td class="mono" style="font-weight: 600; color: #fff;">${formatPrecise(item.total)}</td>
          <td>
            <div class="share-track">
              <div class="share-bar">
                <div class="share-fill" style="width: ${sharePct}%;"></div>
              </div>
              <span class="mono" style="font-size: 11px; color: var(--text-dim);">${sharePct}%</span>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function refreshView() {
    const dates = getSelectedDates(currentRange);
    const agg = aggregateStats(dates);

    renderMetrics(agg, dates.length);
    renderTrendBarChart();
    renderRatio(agg);
    renderHourly(agg.hourlyAgg);
    renderDomainsTable(agg.domainsAgg, agg.totalSeconds, domainSearchInput.value);
  }

  function loadData() {
    chrome.runtime.sendMessage({ type: 'GET_ALL_STATS' }, (res) => {
      if (!res || !res.allStats) return;
      allStatsCache = res.allStats;
      allDatesCache = res.dates || Object.keys(allStatsCache);
      refreshView();
    });
  }

  filterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      filterButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentRange = btn.getAttribute('data-range');
      refreshView();
    });
  });

  domainSearchInput.addEventListener('input', () => {
    const dates = getSelectedDates(currentRange);
    const agg = aggregateStats(dates);
    renderDomainsTable(agg.domainsAgg, agg.totalSeconds, domainSearchInput.value);
  });

  btnOpenSettings.addEventListener('click', () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html') });
    }
  });

  // Export CSV
  if (btnExportCsv) {
    btnExportCsv.addEventListener('click', () => {
      const dates = getSelectedDates(currentRange);
      const agg = aggregateStats(dates);
      const rows = [
        ['Platform', 'Active Seconds', 'Background Seconds', 'Total Seconds', 'Active (Formatted)', 'Background (Formatted)', 'Total (Formatted)']
      ];

      Object.values(agg.domainsAgg).sort((a, b) => b.total - a.total).forEach(item => {
        rows.push([
          item.domain,
          item.active,
          item.hidden,
          item.total,
          formatPrecise(item.active),
          formatPrecise(item.hidden),
          formatPrecise(item.total)
        ]);
      });

      const csvContent = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `watchtime-${currentRange}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  loadData();

  pollInterval = setInterval(() => {
    if (currentRange === 'today') loadData();
  }, 2500);

  window.addEventListener('unload', () => {
    if (pollInterval) clearInterval(pollInterval);
  });
});
