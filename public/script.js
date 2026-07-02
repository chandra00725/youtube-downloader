/* =============================================
   YTGrab - Premium YouTube Downloader
   Frontend Application Logic
   ============================================= */

'use strict';

// ===========================================
// App State
// ===========================================
const state = {
  videoInfo: null,
  selectedFormat: 'mp4',
  selectedQuality: '1080',
  selectedAudioFormat: 'aac',
  selectedAudioQuality: '192',
  selectedTab: 'video',
  selectedSubtitleType: 'manual',
  selectedSubtitleFormat: 'srt',
  isLoading: false,
  isDownloading: false,
  downloadProgress: 0,
  currentDownloadId: null,
  eventSource: null,
  theme: localStorage.getItem('ytgrab-theme') || 'dark',
  history: JSON.parse(localStorage.getItem('ytgrab-history') || '[]'),
  mergeAudio: true,
  embedSubs: false,
  customFilename: '',
  compressed: false
};

// ===========================================
// DOM Elements
// ===========================================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const DOM = {
  themeToggle: null,
  urlInput: null,
  pasteBtn: null,
  analyzeBtn: null,
  loadingSpinner: null,
  errorDisplay: null,
  errorText: null,
  videoInfo: null,
  videoThumbnail: null,
  videoTitle: null,
  videoChannel: null,
  videoDuration: null,
  videoViews: null,
  videoDate: null,
  videoDescription: null,
  descToggle: null,
  downloadOptions: null,
  tabBtns: null,
  videoFormats: null,
  qualityGrid: null,
  compressedToggle: null,
  audioFormats: null,
  audioQualities: null,
  audioTracks: null,
  subtitleTypes: null,
  subtitleFormats: null,
  subtitleList: null,
  mergeAudioToggle: null,
  embedSubsToggle: null,
  customFilename: null,
  downloadSection: null,
  downloadBtn: null,
  progressContainer: null,
  progressFill: null,
  progressPercent: null,
  progressStatus: null,
  progressSpeed: null,
  progressETA: null,
  progressSize: null,
  cancelBtn: null,
  historySection: null,
  historyList: null,
  clearHistoryBtn: null,
  toastContainer: null
};

// ===========================================
// Initialization
// ===========================================
document.addEventListener('DOMContentLoaded', () => {
  cacheDOMElements();
  initTheme();
  renderHistory();
  setupEventListeners();
  DOM.urlInput.focus();
});

/**
 * Cache all DOM element references for performance
 */
function cacheDOMElements() {
  DOM.themeToggle = $('#themeToggle');
  DOM.urlInput = $('#urlInput');
  DOM.pasteBtn = $('#pasteBtn');
  DOM.analyzeBtn = $('#analyzeBtn');
  DOM.loadingSpinner = $('#loadingSpinner');
  DOM.errorDisplay = $('#errorDisplay');
  DOM.errorText = $('#errorText');
  DOM.videoInfo = $('#videoInfo');
  DOM.videoThumbnail = $('#videoThumbnail');
  DOM.videoTitle = $('#videoTitle');
  DOM.videoChannel = $('#videoChannel');
  DOM.videoDuration = $('#videoDuration');
  DOM.videoViews = $('#videoViews');
  DOM.videoDate = $('#videoDate');
  DOM.videoDescription = $('#videoDescription');
  DOM.descToggle = $('#descToggle');
  DOM.downloadOptions = $('#downloadOptions');
  DOM.tabBtns = $$('.tab-btn');
  DOM.videoFormats = $('#videoFormats');
  DOM.qualityGrid = $('#qualityGrid');
  DOM.compressedToggle = $('#compressedToggle');
  DOM.audioFormats = $('#audioFormats');
  DOM.audioQualities = $('#audioQualities');
  DOM.audioTracks = $('#audioTracks');
  DOM.subtitleTypes = $('#subtitleTypes');
  DOM.subtitleFormats = $('#subtitleFormats');
  DOM.subtitleList = $('#subtitleList');
  DOM.mergeAudioToggle = $('#mergeAudioToggle');
  DOM.embedSubsToggle = $('#embedSubsToggle');
  DOM.customFilename = $('#customFilename');
  DOM.downloadSection = $('#downloadSection');
  DOM.downloadBtn = $('#downloadBtn');
  DOM.progressContainer = $('#progressContainer');
  DOM.progressFill = $('#progressFill');
  DOM.progressPercent = $('#progressPercent');
  DOM.progressStatus = $('#progressStatus');
  DOM.progressSpeed = $('#progressSpeed');
  DOM.progressETA = $('#progressETA');
  DOM.progressSize = $('#progressSize');
  DOM.cancelBtn = $('#cancelBtn');
  DOM.historySection = $('#historySection');
  DOM.historyList = $('#historyList');
  DOM.clearHistoryBtn = $('#clearHistoryBtn');
  DOM.toastContainer = $('#toastContainer');
}

/**
 * Setup all event listeners
 */
function setupEventListeners() {
  // Theme toggle
  DOM.themeToggle.addEventListener('click', toggleTheme);

  // URL input & analyze
  DOM.analyzeBtn.addEventListener('click', analyzeVideo);
  DOM.pasteBtn.addEventListener('click', handlePaste);

  DOM.urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      analyzeVideo();
    }
  });

  // Auto-analyze on paste event
  DOM.urlInput.addEventListener('paste', () => {
    setTimeout(() => {
      if (isValidYouTubeUrl(DOM.urlInput.value.trim())) {
        analyzeVideo();
      }
    }, 100);
  });

  // Tab navigation
  DOM.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Video format pills (delegated)
  DOM.videoFormats.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (pill) selectFormat(pill.dataset.format);
  });

  // Quality cards (delegated)
  DOM.qualityGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.quality-card');
    if (card) selectQuality(card.dataset.quality);
  });

  // Audio format pills
  DOM.audioFormats.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (pill) selectAudioFormat(pill.dataset.format);
  });

  // Audio quality pills
  DOM.audioQualities.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (pill) selectAudioQuality(pill.dataset.quality);
  });

  // Subtitle type pills
  DOM.subtitleTypes.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (pill) selectSubtitleType(pill.dataset.type);
  });

  // Subtitle format pills
  DOM.subtitleFormats.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (pill) selectSubtitleFormat(pill.dataset.format);
  });

  // Toggle switches
  DOM.compressedToggle.addEventListener('change', (e) => {
    state.compressed = e.target.checked;
  });

  DOM.mergeAudioToggle.addEventListener('change', (e) => {
    state.mergeAudio = e.target.checked;
  });

  DOM.embedSubsToggle.addEventListener('change', (e) => {
    state.embedSubs = e.target.checked;
  });

  // Custom filename with debounce
  DOM.customFilename.addEventListener('input', debounce((e) => {
    state.customFilename = e.target.value.trim();
  }, 300));

  // Download & cancel buttons
  DOM.downloadBtn.addEventListener('click', startDownload);
  DOM.cancelBtn.addEventListener('click', cancelDownload);

  // Clear history
  DOM.clearHistoryBtn.addEventListener('click', clearHistory);

  // Description toggle
  DOM.descToggle.addEventListener('click', toggleDescription);

  // Keyboard shortcut: Ctrl+V focuses input
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      if (document.activeElement !== DOM.urlInput) {
        DOM.urlInput.focus();
      }
    }
  });
}

// ===========================================
// Theme Management
// ===========================================

/**
 * Initialize theme from saved preference
 */
function initTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
}

/**
 * Toggle between dark and light themes with rotation animation
 */
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('ytgrab-theme', state.theme);

  // Animate icon rotation
  DOM.themeToggle.style.transform = 'rotate(360deg)';
  setTimeout(() => {
    DOM.themeToggle.style.transform = '';
  }, 300);
}

// ===========================================
// URL Analysis
// ===========================================

/**
 * Handle paste button click - read from clipboard and auto-analyze
 */
async function handlePaste() {
  try {
    const text = await navigator.clipboard.readText();
    DOM.urlInput.value = text;
    DOM.urlInput.focus();

    // Visual feedback on paste button
    DOM.pasteBtn.style.color = 'var(--success)';
    setTimeout(() => {
      DOM.pasteBtn.style.color = '';
    }, 1000);

    if (isValidYouTubeUrl(text.trim())) {
      analyzeVideo();
    }
  } catch (err) {
    showToast('Unable to read clipboard. Please paste manually.', 'warning');
  }
}

/**
 * Analyze a YouTube video URL by calling the backend API
 */
async function analyzeVideo() {
  const url = DOM.urlInput.value.trim();

  // Validate URL
  if (!url) {
    showError('Please enter a YouTube URL');
    shakeElement(DOM.urlInput.closest('.input-group'));
    return;
  }

  if (!isValidYouTubeUrl(url)) {
    showError('Please enter a valid YouTube URL');
    shakeElement(DOM.urlInput.closest('.input-group'));
    return;
  }

  // Clear previous state
  hideError();
  state.isLoading = true;
  updateLoadingUI(true);

  try {
    const response = await fetch('/api/info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server error: ${response.status}`);
    }

    const data = await response.json();
    state.videoInfo = data;
    displayVideoInfo(data);
    showToast('Video analyzed successfully!', 'success');
  } catch (err) {
    console.error('Analysis error:', err);

    if (err.message.includes('yt-dlp')) {
      showError('yt-dlp is not installed or not found. Please install it: https://github.com/yt-dlp/yt-dlp');
    } else if (err.message.includes('fetch') || err.name === 'TypeError') {
      showError('Cannot connect to server. Please make sure the server is running.');
    } else {
      showError(err.message || 'Failed to analyze video. Please try again.');
    }

    showToast('Failed to analyze video', 'error');
  } finally {
    state.isLoading = false;
    updateLoadingUI(false);
  }
}

// ===========================================
// Video Info Display
// ===========================================

/**
 * Display video information in the UI
 * @param {Object} data - Video info data from API
 */
function displayVideoInfo(data) {
  // Thumbnail
  DOM.videoThumbnail.src = data.thumbnail || '';
  DOM.videoThumbnail.alt = data.title || 'Video thumbnail';

  // Title
  DOM.videoTitle.textContent = data.title || 'Unknown Title';

  // Channel
  DOM.videoChannel.textContent = data.channel || data.uploader || 'Unknown Channel';

  // Stats
  DOM.videoDuration.textContent = data.duration_string || formatDuration(data.duration);
  DOM.videoViews.textContent = formatNumber(data.view_count) + ' views';
  DOM.videoDate.textContent = formatDate(data.upload_date);

  // Description with truncation
  const desc = data.description || 'No description available.';
  DOM.videoDescription.textContent = desc;

  if (desc.length > 200) {
    DOM.descToggle.classList.remove('hidden');
    DOM.descToggle.textContent = 'Show more';
    DOM.videoDescription.classList.remove('expanded');
  } else {
    DOM.descToggle.classList.add('hidden');
  }

  // Update quality size estimates based on video duration
  updateFileSizes(data);

  // Populate audio tracks & subtitles
  populateAudioTracks(data);
  populateSubtitles(data);

  // Show sections with animation
  DOM.videoInfo.classList.remove('hidden');
  DOM.downloadOptions.classList.remove('hidden');
  DOM.downloadSection.classList.remove('hidden');

  requestAnimationFrame(() => {
    DOM.videoInfo.classList.add('visible');
    DOM.downloadOptions.classList.add('visible');
    DOM.downloadSection.classList.add('visible');
  });
}

/**
 * Toggle description expand/collapse
 */
function toggleDescription() {
  const isExpanded = DOM.videoDescription.classList.toggle('expanded');
  DOM.descToggle.textContent = isExpanded ? 'Show less' : 'Show more';
}

/**
 * Update estimated file sizes based on video duration
 * @param {Object} data - Video info data
 */
function updateFileSizes(data) {
  const duration = data.duration || 0; // in seconds

  // Approximate bitrate-based size estimates
  const sizeEstimates = {
    '2160': (duration * 1.8 * 1024 * 1024) / 60,
    '1080': (duration * 0.6 * 1024 * 1024) / 60,
    '720': (duration * 0.35 * 1024 * 1024) / 60,
    '480': (duration * 0.2 * 1024 * 1024) / 60,
    '360': (duration * 0.12 * 1024 * 1024) / 60
  };

  $$('[data-quality-size]').forEach((el) => {
    const quality = el.dataset.qualitySize;
    if (sizeEstimates[quality]) {
      el.textContent = '~' + formatBytes(sizeEstimates[quality]);
    }
  });
}

/**
 * Populate audio tracks list from video data
 * @param {Object} data - Video info data
 */
function populateAudioTracks(data) {
  const tracks = data.audio_tracks ||
    data.formats?.filter((f) => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none')) || [];

  if (tracks.length === 0) {
    DOM.audioTracks.innerHTML = '<p class="empty-state">No separate audio tracks available</p>';
    return;
  }

  DOM.audioTracks.innerHTML = tracks.slice(0, 10).map((track, i) => `
    <div class="track-item" data-format-id="${track.format_id || i}">
      <div class="track-info">
        <span class="track-name">${escapeHtml(track.language || track.format_note || 'Audio Track ' + (i + 1))}</span>
        <span class="track-detail">${escapeHtml(track.acodec || 'Unknown codec')} · ${track.abr ? track.abr + 'kbps' : 'Unknown bitrate'} · ${track.filesize ? formatBytes(track.filesize) : 'Unknown size'}</span>
      </div>
      <button class="btn-sm" onclick="selectAudioTrack('${track.format_id || i}')">Select</button>
    </div>
  `).join('');
}

/**
 * Populate subtitles list from video data
 * @param {Object} data - Video info data
 */
function populateSubtitles(data) {
  const subs = state.selectedSubtitleType === 'manual'
    ? data.subtitles || {}
    : data.automatic_captions || {};

  const langs = Object.keys(subs);

  if (langs.length === 0) {
    DOM.subtitleList.innerHTML = `<p class="empty-state">No ${state.selectedSubtitleType === 'auto' ? 'auto-generated' : 'manual'} subtitles available</p>`;
    return;
  }

  DOM.subtitleList.innerHTML = langs.map((lang) => {
    const langName = getLanguageName(lang);
    return `
      <div class="subtitle-item">
        <div class="subtitle-info">
          <span class="subtitle-lang">${escapeHtml(langName)}</span>
          <span class="subtitle-detail">${lang.toUpperCase()}</span>
        </div>
        <button class="btn-sm" onclick="downloadSubtitle('${lang}', ${state.selectedSubtitleType === 'auto'})">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Download
        </button>
      </div>
    `;
  }).join('');
}

// ===========================================
// Tab Navigation
// ===========================================

/**
 * Switch between download option tabs
 * @param {string} tabName - Tab identifier (video, audio, subtitles, advanced)
 */
function switchTab(tabName) {
  state.selectedTab = tabName;

  // Update tab button active states
  DOM.tabBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  // Update tab panel visibility
  $$('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab${capitalize(tabName)}`);
  });
}

// ===========================================
// Format & Quality Selection
// ===========================================

/**
 * Select video format (mp4, webm, flv, mkv)
 * @param {string} format - Format identifier
 */
function selectFormat(format) {
  state.selectedFormat = format;
  DOM.videoFormats.querySelectorAll('.pill').forEach((pill) => {
    pill.classList.toggle('selected', pill.dataset.format === format);
  });
}

/**
 * Select video quality (2160, 1080, 720, 480, 360)
 * @param {string} quality - Quality identifier
 */
function selectQuality(quality) {
  state.selectedQuality = quality;
  DOM.qualityGrid.querySelectorAll('.quality-card').forEach((card) => {
    card.classList.toggle('selected', card.dataset.quality === quality);
  });
}

/**
 * Select audio format (aac, mp3, opus, flac)
 * @param {string} format - Audio format identifier
 */
function selectAudioFormat(format) {
  state.selectedAudioFormat = format;
  DOM.audioFormats.querySelectorAll('.pill').forEach((pill) => {
    pill.classList.toggle('selected', pill.dataset.format === format);
  });
}

/**
 * Select audio quality bitrate
 * @param {string} quality - Audio quality (320, 192, 128)
 */
function selectAudioQuality(quality) {
  state.selectedAudioQuality = quality;
  DOM.audioQualities.querySelectorAll('.pill').forEach((pill) => {
    pill.classList.toggle('selected', pill.dataset.quality === quality);
  });
}

/**
 * Select subtitle type (manual or auto-generated)
 * @param {string} type - Subtitle type
 */
function selectSubtitleType(type) {
  state.selectedSubtitleType = type;
  DOM.subtitleTypes.querySelectorAll('.pill').forEach((pill) => {
    pill.classList.toggle('selected', pill.dataset.type === type);
  });

  // Re-populate subtitles for the new type
  if (state.videoInfo) {
    populateSubtitles(state.videoInfo);
  }
}

/**
 * Select subtitle format (srt or vtt)
 * @param {string} format - Subtitle format
 */
function selectSubtitleFormat(format) {
  state.selectedSubtitleFormat = format;
  DOM.subtitleFormats.querySelectorAll('.pill').forEach((pill) => {
    pill.classList.toggle('selected', pill.dataset.format === format);
  });
}

/**
 * Select a specific audio track from the list
 * @param {string} formatId - Format ID of the audio track
 */
function selectAudioTrack(formatId) {
  DOM.audioTracks.querySelectorAll('.track-item').forEach((item) => {
    item.classList.toggle('selected', item.dataset.formatId === formatId);
  });
  showToast('Audio track selected', 'info');
}

// ===========================================
// Download
// ===========================================

/**
 * Start downloading based on current tab and selections
 */
async function startDownload() {
  if (!state.videoInfo || state.isDownloading) return;

  const url = DOM.urlInput.value.trim();
  if (!url) return;

  state.isDownloading = true;
  DOM.downloadBtn.disabled = true;
  DOM.downloadBtn.innerHTML = `
    <div class="spinner" style="width:20px;height:20px;border-width:2px;"></div>
    <span>Preparing...</span>
  `;

  const body = { url };

  // Build request body based on active tab
  switch (state.selectedTab) {
    case 'video':
      body.quality = state.selectedQuality;
      body.ext = state.selectedFormat;
      body.mergeAudio = state.mergeAudio;
      body.compressed = state.compressed;
      break;
    case 'audio':
      body.audioOnly = true;
      body.audioFormat = state.selectedAudioFormat;
      body.audioQuality = state.selectedAudioQuality;
      break;
    case 'subtitles':
      showToast('Select a subtitle language from the list to download', 'info');
      resetDownloadUI();
      return;
    default:
      break;
  }

  // Add advanced options
  if (state.customFilename) {
    body.filename = state.customFilename;
  }
  if (state.embedSubs) {
    body.embedSubs = true;
  }

  try {
    const response = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Download failed: ${response.status}`);
    }

    const data = await response.json();
    state.currentDownloadId = data.downloadId;

    // Show progress UI
    DOM.progressContainer.classList.remove('hidden');
    DOM.cancelBtn.classList.remove('hidden');

    // Track progress via SSE
    trackProgress(data.downloadId);
  } catch (err) {
    console.error('Download error:', err);
    showToast(err.message || 'Failed to start download', 'error');
    resetDownloadUI();
  }
}

/**
 * Track download progress via Server-Sent Events
 * @param {string} downloadId - Download identifier
 */
function trackProgress(downloadId) {
  // Close any existing event source
  if (state.eventSource) {
    state.eventSource.close();
  }

  state.eventSource = new EventSource(`/api/progress/${downloadId}`);

  state.eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      updateProgress(data);

      if (data.status === 'complete') {
        state.eventSource.close();
        state.eventSource = null;

        // Trigger file download via hidden anchor
        downloadFile(downloadId, state.videoInfo?.title || 'download');

        // Add to history
        addToHistory({
          title: state.videoInfo?.title || 'Unknown',
          thumbnail: state.videoInfo?.thumbnail || '',
          format: state.selectedTab === 'audio' ? state.selectedAudioFormat : state.selectedFormat,
          quality: state.selectedTab === 'audio' ? state.selectedAudioQuality + 'kbps' : state.selectedQuality + 'p',
          date: new Date().toISOString(),
          url: DOM.urlInput.value.trim()
        });

        showToast('Download complete!', 'success');
        setTimeout(resetDownloadUI, 2000);
      } else if (data.status === 'error') {
        state.eventSource.close();
        state.eventSource = null;
        showToast(data.message || 'Download failed', 'error');
        resetDownloadUI();
      }
    } catch (e) {
      console.error('Progress parse error:', e);
    }
  };

  state.eventSource.onerror = () => {
    state.eventSource.close();
    state.eventSource = null;

    if (state.isDownloading) {
      showToast('Connection lost. Download may still be in progress.', 'warning');
      resetDownloadUI();
    }
  };
}

/**
 * Update progress bar and stats display
 * @param {Object} data - Progress data from SSE
 */
function updateProgress(data) {
  const percent = Math.min(data.progress || 0, 100);

  DOM.progressFill.style.width = percent + '%';
  DOM.progressPercent.textContent = Math.round(percent) + '%';

  if (data.speed) DOM.progressSpeed.textContent = data.speed;
  if (data.eta) DOM.progressETA.textContent = data.eta;
  if (data.totalSize) DOM.progressSize.textContent = data.totalSize;
  if (data.status && data.status !== 'complete' && data.status !== 'error') {
    DOM.progressStatus.textContent = capitalize(data.status);
  }
}

/**
 * Reset progress bar to initial state
 */
function resetProgress() {
  DOM.progressFill.style.width = '0%';
  DOM.progressPercent.textContent = '0%';
  DOM.progressStatus.textContent = 'Preparing...';
  DOM.progressSpeed.textContent = '\u2014';
  DOM.progressETA.textContent = '\u2014';
  DOM.progressSize.textContent = '\u2014';
}

/**
 * Reset the entire download UI to its initial state
 */
function resetDownloadUI() {
  state.isDownloading = false;
  state.currentDownloadId = null;
  DOM.downloadBtn.disabled = false;
  DOM.downloadBtn.innerHTML = `
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="7 10 12 15 17 10"/>
      <line x1="12" y1="15" x2="12" y2="3"/>
    </svg>
    <span>Download Now</span>
  `;
  DOM.progressContainer.classList.add('hidden');
  DOM.cancelBtn.classList.add('hidden');
  resetProgress();
}

/**
 * Trigger browser file download via temporary anchor element
 * @param {string} downloadId - Download identifier
 * @param {string} title - Video title for the filename
 */
function downloadFile(downloadId, title) {
  const a = document.createElement('a');
  a.href = `/api/file/${downloadId}`;
  a.download = title;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Cancel the current download
 */
function cancelDownload() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }

  // Notify server to cancel
  if (state.currentDownloadId) {
    fetch(`/api/cancel/${state.currentDownloadId}`, { method: 'POST' }).catch(() => {});
  }

  showToast('Download cancelled', 'info');
  resetDownloadUI();
}

/**
 * Download a subtitle file
 * @param {string} lang - Language code
 * @param {boolean} isAuto - Whether it's auto-generated
 */
async function downloadSubtitle(lang, isAuto) {
  try {
    const url = DOM.urlInput.value.trim();
    const response = await fetch('/api/subtitles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        lang,
        auto: isAuto,
        format: state.selectedSubtitleFormat
      })
    });

    if (!response.ok) {
      throw new Error('Failed to download subtitles');
    }

    // Download as blob
    const blob = await response.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.videoInfo?.title || 'subtitles'}.${lang}.${state.selectedSubtitleFormat}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);

    showToast(`Subtitles (${lang}) downloaded!`, 'success');
  } catch (err) {
    showToast('Failed to download subtitles', 'error');
  }
}

// ===========================================
// Download History
// ===========================================

/**
 * Add an item to download history (max 20 items)
 * @param {Object} item - History item with title, thumbnail, format, quality, date, url
 */
function addToHistory(item) {
  state.history.unshift(item);

  // Keep max 20 items
  if (state.history.length > 20) {
    state.history = state.history.slice(0, 20);
  }

  localStorage.setItem('ytgrab-history', JSON.stringify(state.history));
  renderHistory();
}

/**
 * Render the download history list
 */
function renderHistory() {
  if (state.history.length === 0) {
    DOM.historyList.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.3">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        <p>No downloads yet</p>
        <p class="empty-hint">Your download history will appear here</p>
      </div>
    `;
    return;
  }

  DOM.historyList.innerHTML = state.history.map((item, i) => `
    <div class="history-item">
      <img class="history-thumb" src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" onerror="this.style.display='none'">
      <div class="history-details">
        <div class="history-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
        <div class="history-meta">
          <span>${item.format?.toUpperCase() || 'MP4'}</span>
          <span>${item.quality || '1080p'}</span>
          <span>${formatRelativeTime(new Date(item.date))}</span>
        </div>
      </div>
      <div class="history-actions">
        <button class="btn-sm" onclick="redownload(${i})" title="Re-download">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </button>
      </div>
    </div>
  `).join('');
}

/**
 * Re-download a video from history
 * @param {number} index - History item index
 */
function redownload(index) {
  const item = state.history[index];
  if (item && item.url) {
    DOM.urlInput.value = item.url;
    analyzeVideo();
    showToast('Re-analyzing video...', 'info');
  }
}

/**
 * Clear all download history
 */
function clearHistory() {
  state.history = [];
  localStorage.removeItem('ytgrab-history');
  renderHistory();
  showToast('History cleared', 'info');
}

// ===========================================
// Toast Notifications
// ===========================================

/**
 * Show a toast notification with auto-dismiss
 * @param {string} message - Toast message text
 * @param {string} type - Toast type: 'success', 'error', 'warning', 'info'
 */
function showToast(message, type = 'info') {
  const icons = {
    success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <div class="toast-content">
      <span class="toast-message">${escapeHtml(message)}</span>
    </div>
    <button class="toast-close" onclick="this.closest('.toast').remove()">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
  `;

  DOM.toastContainer.appendChild(toast);

  // Auto-remove after 4 seconds with exit animation
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ===========================================
// UI Helpers
// ===========================================

/**
 * Show inline error message below the input
 * @param {string} message - Error message
 */
function showError(message) {
  DOM.errorText.textContent = message;
  DOM.errorDisplay.classList.remove('hidden');
}

/**
 * Hide the inline error message
 */
function hideError() {
  DOM.errorDisplay.classList.add('hidden');
}

/**
 * Update the loading state of the analyze button
 * @param {boolean} loading - Whether currently loading
 */
function updateLoadingUI(loading) {
  if (loading) {
    DOM.analyzeBtn.disabled = true;
    DOM.analyzeBtn.classList.add('hidden');
    DOM.loadingSpinner.classList.remove('hidden');
  } else {
    DOM.analyzeBtn.disabled = false;
    DOM.analyzeBtn.classList.remove('hidden');
    DOM.loadingSpinner.classList.add('hidden');
  }
}

/**
 * Apply shake animation to an element for invalid input feedback
 * @param {HTMLElement} element - Element to shake
 */
function shakeElement(element) {
  element.classList.add('shake');
  setTimeout(() => element.classList.remove('shake'), 500);
}

// ===========================================
// Utility Functions
// ===========================================

/**
 * Format bytes to human-readable string (B, KB, MB, GB)
 * @param {number} bytes - Number of bytes
 * @returns {string} Formatted string
 */
function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Format a number with locale-specific separators
 * @param {number} num - Number to format
 * @returns {string} Formatted number string
 */
function formatNumber(num) {
  if (!num && num !== 0) return '0';
  return Number(num).toLocaleString();
}

/**
 * Format a duration in seconds to HH:MM:SS or MM:SS
 * @param {number} seconds - Duration in seconds
 * @returns {string} Formatted duration
 */
function formatDuration(seconds) {
  if (!seconds) return '0:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Format a date string (YYYYMMDD or ISO) to readable format
 * @param {string} dateStr - Date string
 * @returns {string} Formatted date
 */
function formatDate(dateStr) {
  if (!dateStr) return 'Unknown';

  try {
    // Handle YYYYMMDD format from yt-dlp
    if (/^\d{8}$/.test(dateStr)) {
      const year = dateStr.slice(0, 4);
      const month = dateStr.slice(4, 6);
      const day = dateStr.slice(6, 8);
      dateStr = `${year}-${month}-${day}`;
    }

    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

/**
 * Format a date to a relative time string
 * @param {Date} date - Date object
 * @returns {string} Relative time string ("2 min ago", "Yesterday", etc.)
 */
function formatRelativeTime(date) {
  const now = new Date();
  const diffMs = now - date;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`;
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay} days ago`;
  if (diffDay < 30) return `${Math.floor(diffDay / 7)} week${Math.floor(diffDay / 7) > 1 ? 's' : ''} ago`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Validate a YouTube URL against known patterns
 * @param {string} url - URL to validate
 * @returns {boolean} Whether the URL is a valid YouTube URL
 */
function isValidYouTubeUrl(url) {
  const patterns = [
    /^(https?:\/\/)?(www\.)?youtube\.com\/watch\?v=[\w-]{11}/,
    /^(https?:\/\/)?(www\.)?youtube\.com\/shorts\/[\w-]{11}/,
    /^(https?:\/\/)?youtu\.be\/[\w-]{11}/,
    /^(https?:\/\/)?(www\.)?youtube\.com\/embed\/[\w-]{11}/,
    /^(https?:\/\/)?(music\.)?youtube\.com\/watch\?v=[\w-]{11}/,
    /^(https?:\/\/)?(www\.)?youtube\.com\/playlist\?list=[\w-]+/
  ];
  return patterns.some((pattern) => pattern.test(url));
}

/**
 * Debounce a function to limit execution frequency
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {Function} Debounced function
 */
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * Capitalize the first letter of a string
 * @param {string} str - String to capitalize
 * @returns {string} Capitalized string
 */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Escape HTML special characters to prevent XSS
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Get a human-readable language name from an ISO language code
 * @param {string} code - ISO language code
 * @returns {string} Language name
 */
function getLanguageName(code) {
  const languages = {
    en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian',
    pt: 'Portuguese', ru: 'Russian', ja: 'Japanese', ko: 'Korean', zh: 'Chinese',
    ar: 'Arabic', hi: 'Hindi', bn: 'Bengali', pa: 'Punjabi', te: 'Telugu',
    mr: 'Marathi', ta: 'Tamil', ur: 'Urdu', gu: 'Gujarati', kn: 'Kannada',
    ml: 'Malayalam', th: 'Thai', vi: 'Vietnamese', id: 'Indonesian', ms: 'Malay',
    tr: 'Turkish', pl: 'Polish', nl: 'Dutch', sv: 'Swedish', da: 'Danish',
    no: 'Norwegian', fi: 'Finnish', el: 'Greek', cs: 'Czech', ro: 'Romanian',
    hu: 'Hungarian', uk: 'Ukrainian', he: 'Hebrew',
    'zh-Hans': 'Chinese (Simplified)',
    'zh-Hant': 'Chinese (Traditional)',
    'pt-BR': 'Portuguese (Brazil)'
  };

  return languages[code] || code.toUpperCase();
}

// ===========================================
// Global Exports (for inline event handlers)
// ===========================================
window.selectAudioTrack = selectAudioTrack;
window.downloadSubtitle = downloadSubtitle;
window.redownload = redownload;
