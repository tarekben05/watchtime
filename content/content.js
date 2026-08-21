/**
 * WatchTime Tracker - Content Script
 * Robust HTML5 video/audio playback detection with strict real-media filtering.
 */

(function () {
  // If already loaded in this frame, just trigger an immediate rescan
  if (window.__WATCH_TRACKER_LOADED__) {
    if (typeof window.__WATCH_TRACKER_RESCAN__ === 'function') {
      window.__WATCH_TRACKER_RESCAN__();
    }
    return;
  }
  window.__WATCH_TRACKER_LOADED__ = true;

  // Ignore extension pages or chrome internals
  if (window.location.protocol === 'chrome-extension:' || window.location.protocol === 'chrome:') {
    return;
  }

  const observedMediaElements = new Set();
  let heartbeatInterval = null;
  let audioContext = null;

  // Check if a media element is an actual user-watched video or audio stream
  function isRealMediaPlaying(media) {
    if (!media || !document.contains(media)) return false;

    // Must be in active playback state
    if (media.paused || media.ended || media.seeking || media.readyState < 2) {
      return false;
    }

    const tagName = media.tagName.toLowerCase();

    // Audio Element: Must produce audible sound or be explicitly unmuted
    if (tagName === 'audio') {
      return !media.muted && media.volume > 0.01;
    }

    // Video Element
    if (tagName === 'video') {
      // 1. Audible video (sound is on) -> definitely real media
      if (!media.muted && media.volume > 0.01) {
        return true;
      }

      // 2. Muted video: Check if it's a real video stream vs tiny background/ad/decoration
      const rect = media.getBoundingClientRect();
      const style = window.getComputedStyle(media);

      const isHidden = style.visibility === 'hidden' ||
                       style.display === 'none' ||
                       parseFloat(style.opacity || '1') < 0.1 ||
                       rect.width < 160 ||
                       rect.height < 90;

      if (isHidden) return false;

      // Exclude short looping background decorations (e.g. animated GIFs converted to webm < 6s)
      const isShortLoop = media.loop && media.duration > 0 && media.duration < 6;
      if (isShortLoop) return false;

      return true;
    }

    return false;
  }

  // Find and attach listeners to media elements on the page
  function scanForMediaElements() {
    const mediaNodes = document.querySelectorAll('video, audio');
    mediaNodes.forEach(media => {
      if (!observedMediaElements.has(media)) {
        attachMediaListeners(media);
      }
    });
    evaluatePlaybackState();
  }

  // Attach event listeners to media elements
  function attachMediaListeners(media) {
    observedMediaElements.add(media);

    const eventNames = ['play', 'playing', 'pause', 'ended', 'emptied', 'waiting', 'ratechange', 'volumechange', 'timeupdate'];
    eventNames.forEach(evt => {
      media.addEventListener(evt, evaluatePlaybackState, { passive: true });
    });
  }

  // Determine if any qualified media is actively playing
  function getActiveMediaInfo() {
    let isPlaying = false;
    let isVideo = false;
    let isAudio = false;
    let longestCurrentTime = 0;
    let longestDuration = 0;
    let activeCount = 0;

    for (const media of Array.from(observedMediaElements)) {
      if (!document.contains(media)) {
        observedMediaElements.delete(media);
        continue;
      }

      if (isRealMediaPlaying(media)) {
        isPlaying = true;
        activeCount++;
        const tagName = media.tagName.toLowerCase();
        if (tagName === 'video') {
          isVideo = true;
        } else if (tagName === 'audio') {
          isAudio = true;
        }

        if (media.currentTime > longestCurrentTime) {
          longestCurrentTime = media.currentTime;
          longestDuration = media.duration || 0;
        }
      }
    }

    return {
      isPlaying,
      mediaType: isVideo ? 'video' : (isAudio ? 'audio' : 'video'),
      mediaCount: activeCount,
      currentTime: longestCurrentTime,
      duration: longestDuration
    };
  }

  // Sanitize title for privacy and safety
  function getSanitizedTitle() {
    let title = document.title || '';
    if (title.length > 80) {
      title = title.substring(0, 80) + '...';
    }
    return title;
  }

  // Send current playback status to background service worker
  function sendHeartbeat(forceState = null) {
    const mediaInfo = forceState !== null ? forceState : getActiveMediaInfo();

    try {
      chrome.runtime.sendMessage({
        type: 'HEARTBEAT_MEDIA_STATE',
        isPlaying: mediaInfo.isPlaying,
        title: getSanitizedTitle(),
        url: window.location.origin + window.location.pathname,
        documentHidden: document.visibilityState === 'hidden' || document.hidden,
        mediaType: mediaInfo.mediaType,
        mediaCount: mediaInfo.mediaCount,
        currentTime: mediaInfo.currentTime,
        duration: mediaInfo.duration
      }).catch(() => {});
    } catch (e) {}
  }

  // Re-evaluate state when playback events occur
  function evaluatePlaybackState() {
    const mediaInfo = getActiveMediaInfo();

    if (mediaInfo.isPlaying) {
      sendHeartbeat(mediaInfo);
      if (!heartbeatInterval) {
        heartbeatInterval = setInterval(() => sendHeartbeat(), 1000);
      }
    } else {
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }
      // Immediately notify background that playback stopped
      sendHeartbeat({ isPlaying: false, mediaType: 'video', mediaCount: 0, currentTime: 0, duration: 0 });
    }
  }

  // Visibility & Focus listeners
  document.addEventListener('visibilitychange', evaluatePlaybackState);
  window.addEventListener('focus', evaluatePlaybackState);

  // MutationObserver to detect dynamically added video/audio elements (YouTube, Netflix, SPAs)
  const domObserver = new MutationObserver(mutations => {
    let shouldScan = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === 1) {
          if (node.tagName === 'VIDEO' || node.tagName === 'AUDIO' || (node.querySelector && node.querySelector('video, audio'))) {
            shouldScan = true;
            break;
          }
        }
      }
      if (shouldScan) break;
    }
    if (shouldScan) {
      scanForMediaElements();
    }
  });

  if (document.body) {
    domObserver.observe(document.body, { childList: true, subtree: true });
    scanForMediaElements();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      domObserver.observe(document.body, { childList: true, subtree: true });
      scanForMediaElements();
    });
  }

  // YouTube / SPA navigation listeners
  window.addEventListener('yt-navigate-finish', () => setTimeout(scanForMediaElements, 400));
  window.addEventListener('popstate', () => setTimeout(scanForMediaElements, 400));

  // Synthesize warning audio chime using Web Audio API
  function playWarningAudioChime(isExceeded = false) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      if (!audioContext) {
        audioContext = new AudioContextClass();
      }

      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }

      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();

      osc.type = isExceeded ? 'sawtooth' : 'sine';
      
      if (isExceeded) {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(390, now + 0.15);
      } else {
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.18);
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.45);
    } catch (e) {}
  }

  // Pause all playing media on page
  function pauseAllMedia() {
    observedMediaElements.forEach(media => {
      try {
        if (!media.paused) media.pause();
      } catch (e) {}
    });
  }

  // Render floating in-page warning banner
  function showWarningBanner(warning, settings) {
    if (settings && settings.soundAlerts) {
      playWarningAudioChime(warning.isExceeded);
    }

    if (settings && settings.autoPause) {
      pauseAllMedia();
    }

    if (window.self !== window.top) return;

    let container = document.getElementById('watch-tracker-warning-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'watch-tracker-warning-container';
      document.body.appendChild(container);
    }

    const isExceeded = !!warning.isExceeded;
    const bannerClass = isExceeded ? 'wt-banner wt-exceeded' : 'wt-banner wt-approaching';
    const percent = Math.min(100, Math.max(0, warning.percent || 100));

    container.innerHTML = `
      <div class="${bannerClass}">
        <div class="wt-header">
          <div class="wt-title-wrap">
            <span class="wt-icon">${isExceeded ? '🛑' : '⚠️'}</span>
            <h4 class="wt-title">${warning.title || 'Watch Time Notice'}</h4>
          </div>
          <button class="wt-close-btn" id="wt-btn-close" title="Dismiss">&times;</button>
        </div>
        <p class="wt-message">${warning.message || ''}</p>
        <div class="wt-progress-wrap">
          <div class="wt-progress-bar-bg">
            <div class="wt-progress-bar-fill" style="width: ${percent}%;"></div>
          </div>
          <div class="wt-progress-labels">
            <span>Progress: ${percent}%</span>
            <span>${isExceeded ? 'Limit Exceeded' : 'Time Running Out'}</span>
          </div>
        </div>
        <div class="wt-actions">
          <button class="wt-btn wt-btn-primary" id="wt-btn-snooze">
            <span>⏰ Snooze +15m</span>
          </button>
          <button class="wt-btn wt-btn-secondary" id="wt-btn-dismiss">
            <span>Dismiss</span>
          </button>
        </div>
      </div>
    `;

    const closeBanner = () => {
      if (container) {
        container.style.animation = 'wt-fade-out 0.25s forwards';
        setTimeout(() => {
          if (container && container.parentNode) {
            container.parentNode.removeChild(container);
          }
        }, 250);
      }
    };

    const closeBtn = container.querySelector('#wt-btn-close');
    const dismissBtn = container.querySelector('#wt-btn-dismiss');
    const snoozeBtn = container.querySelector('#wt-btn-snooze');

    if (closeBtn) closeBtn.onclick = closeBanner;
    if (dismissBtn) dismissBtn.onclick = closeBanner;

    if (snoozeBtn) {
      snoozeBtn.onclick = () => {
        chrome.runtime.sendMessage({
          type: 'SNOOZE_WARNING',
          warningId: warning.id,
          minutes: 15
        }).catch(() => {});
        closeBanner();
      };
    }

    if (!isExceeded) {
      setTimeout(closeBanner, 12000);
    }
  }

  // Listen for messages from background worker
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SHOW_WARNING_BANNER') {
      showWarningBanner(message.warning, message.settings);
      sendResponse({ status: 'banner_displayed' });
      return true;
    }

    if (message.type === 'PLAY_AUDIO_CHIME') {
      playWarningAudioChime(message.isExceeded);
      sendResponse({ status: 'chime_played' });
      return true;
    }

    if (message.type === 'FORCE_PAUSE_MEDIA') {
      pauseAllMedia();
      sendResponse({ status: 'media_paused' });
      return true;
    }
  });

  window.__WATCH_TRACKER_RESCAN__ = () => {
    scanForMediaElements();
    evaluatePlaybackState();
  };

  // Initial check on load
  evaluatePlaybackState();
})();
