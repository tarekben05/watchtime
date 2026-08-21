/**
 * WatchTime Tracker - Minimalist Popup Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  const statusBadge = document.getElementById('tracking-status-badge');
  const btnToggleTracking = document.getElementById('btn-toggle-tracking');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const btnOpenDashboard = document.getElementById('btn-open-dashboard');
  const btnOpenOptions = document.getElementById('btn-open-options');
  const btnFooterDashboard = document.getElementById('btn-footer-dashboard');

  const heroTotalTime = document.getElementById('hero-total-time');
  const heroProgressBar = document.getElementById('hero-progress-bar');
  const heroPercentText = document.getElementById('hero-percent-text');
  const heroRemainingText = document.getElementById('hero-remaining-text');

  const activeTime = document.getElementById('active-time');
  const hiddenTime = document.getElementById('hidden-time');

  const livePlayingCount = document.getElementById('live-playing-count');
  const liveTabsContainer = document.getElementById('live-tabs-container');
  const domainsListContainer = document.getElementById('domains-list-container');

  let pollInterval = null;

  // Format seconds to HH:MM:SS (00:00:00)
  function formatHMS(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  // Format dynamic duration with seconds (e.g. 45s, 2m 15s, 1h 24m 30s)
  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}h ${m}m ${sec}s`;
    if (m > 0) return `${m}m ${sec}s`;
    return `${sec}s`;
  }

  function updateUI(data) {
    if (!data) return;
    const { dayStats, settings, activeSessions, isTracking } = data;

    // Status indicator
    if (isTracking) {
      statusBadge.classList.remove('paused');
      statusBadge.querySelector('.status-text').textContent = 'Live';
      iconPause.classList.remove('hidden');
      iconPlay.classList.add('hidden');
    } else {
      statusBadge.classList.add('paused');
      statusBadge.querySelector('.status-text').textContent = 'Paused';
      iconPause.classList.add('hidden');
      iconPlay.classList.remove('hidden');
    }

    const totalSec = dayStats?.totalSeconds || 0;
    const actSec = dayStats?.activeSeconds || 0;
    const hidSec = dayStats?.hiddenSeconds || 0;

    heroTotalTime.textContent = formatHMS(totalSec);
    activeTime.textContent = formatDuration(actSec);
    hiddenTime.textContent = formatDuration(hidSec);

    // Limit calculation
    const dailyLimitMin = settings?.dailyTotalLimit || 0;
    if (dailyLimitMin > 0) {
      const limitSec = dailyLimitMin * 60;
      const pct = Math.min(100, Math.round((totalSec / limitSec) * 100));
      const remSec = Math.max(0, limitSec - totalSec);

      heroProgressBar.style.width = `${pct}%`;
      heroPercentText.textContent = `${pct}% of daily limit`;

      if (pct >= 100) {
        heroProgressBar.className = 'limit-bar exceed';
        heroRemainingText.textContent = 'Limit reached';
      } else if (pct >= (settings.warnThresholdPercent || 80)) {
        heroProgressBar.className = 'limit-bar warn';
        heroRemainingText.textContent = `${formatDuration(remSec)} left`;
      } else {
        heroProgressBar.className = 'limit-bar';
        heroRemainingText.textContent = `${formatDuration(remSec)} left`;
      }
    } else {
      heroProgressBar.style.width = '0%';
      heroPercentText.textContent = 'No daily limit set';
      heroRemainingText.textContent = '';
    }

    // Render Playing Now
    renderLiveSessions(activeSessions || []);

    // Render Top Sites
    renderTopSites(dayStats?.domains || {});
  }

  function renderLiveSessions(sessions) {
    livePlayingCount.textContent = sessions.length;

    if (sessions.length === 0) {
      liveTabsContainer.innerHTML = '<div class="empty-state">No media playing</div>';
      return;
    }

    liveTabsContainer.innerHTML = sessions.map(tab => {
      const isAct = tab.status === 'active';
      return `
        <div class="session-item">
          <div class="session-main">
            <img class="favicon" src="https://www.google.com/s2/favicons?domain=${tab.domain}&sz=32" alt="">
            <span class="session-title" title="${tab.title || tab.domain}">${tab.title || tab.domain}</span>
          </div>
          <span class="session-tag ${isAct ? 'active' : 'hidden'}">${isAct ? 'Active' : 'Background'}</span>
        </div>
      `;
    }).join('');
  }

  function renderTopSites(domains) {
    const keys = Object.keys(domains);
    if (keys.length === 0) {
      domainsListContainer.innerHTML = '<div class="empty-state">No activity recorded today</div>';
      return;
    }

    const sorted = keys
      .map(k => ({ domain: k, ...domains[k] }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);

    domainsListContainer.innerHTML = sorted.map(item => `
      <div class="domain-item">
        <div class="domain-main">
          <img class="favicon" src="https://www.google.com/s2/favicons?domain=${item.domain}&sz=32" alt="">
          <span class="domain-name">${item.domain}</span>
        </div>
        <span class="domain-time">${formatDuration(item.total)}</span>
      </div>
    `).join('');
  }

  function fetchLiveState() {
    chrome.runtime.sendMessage({ type: 'GET_LIVE_STATE' }, (response) => {
      if (chrome.runtime.lastError || !response) return;
      updateUI(response);
    });
  }

  btnToggleTracking.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'TOGGLE_TRACKING' }, () => fetchLiveState());
  });

  btnOpenDashboard.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
  });

  btnFooterDashboard.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
  });

  btnOpenOptions.addEventListener('click', () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html') });
    }
  });

  fetchLiveState();
  pollInterval = setInterval(fetchLiveState, 1000);

  window.addEventListener('unload', () => {
    if (pollInterval) clearInterval(pollInterval);
  });
});
