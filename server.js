// ============================================================================
//  YouTube Video Downloader - Express.js Backend
//  Uses yt-dlp system binary for downloading YouTube content
// ============================================================================

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================================
//  Configuration
// ============================================================================

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
const FILE_CLEANUP_INTERVAL_MS = 10 * 60 * 1000;   // 10 minutes
const FILE_MAX_AGE_MS = 30 * 60 * 1000;             // 30 minutes
const SCHEDULED_DELETE_MS = 10 * 60 * 1000;          // 10 minutes after serving

// In-memory stores for download progress and SSE clients
const downloadProgress = new Map();
const sseClients = new Map(); // downloadId -> Set of response objects

// ============================================================================
//  Middleware
// ============================================================================

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Request logging with timestamp
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
});
app.use('/api/', limiter);

// ============================================================================
//  Helpers
// ============================================================================

/**
 * Resolve the yt-dlp binary path for the current platform.
 * Checks common install locations on Windows and falls back to PATH.
 */
function getYtDlpPath() {
  const isWindows = process.platform === 'win32';

  if (isWindows) {
    // Check common Windows locations
    const candidates = [
      'yt-dlp.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages', 'yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe', 'yt-dlp.exe'),
      path.join(process.env.USERPROFILE || '', 'scoop', 'shims', 'yt-dlp.exe'),
      path.join('C:', 'ProgramData', 'chocolatey', 'bin', 'yt-dlp.exe'),
    ];

    for (const candidate of candidates) {
      try {
        execSync(`"${candidate}" --version`, { stdio: 'pipe' });
        return candidate;
      } catch { /* continue */ }
    }
  }

  // Fallback: assume yt-dlp is on PATH
  try {
    execSync('yt-dlp --version', { stdio: 'pipe' });
    return 'yt-dlp';
  } catch {
    return null;
  }
}

/**
 * Validate that a URL is a genuine YouTube URL.
 * Supports: youtube.com/watch, youtu.be, shorts, embed, live, music.
 */
function isValidYouTubeUrl(url) {
  if (!url || typeof url !== 'string') return false;

  const patterns = [
    /^https?:\/\/(www\.)?youtube\.com\/watch\?/,
    /^https?:\/\/(www\.)?youtube\.com\/shorts\//,
    /^https?:\/\/(www\.)?youtube\.com\/embed\//,
    /^https?:\/\/(www\.)?youtube\.com\/live\//,
    /^https?:\/\/(www\.)?youtube\.com\/v\//,
    /^https?:\/\/youtu\.be\//,
    /^https?:\/\/music\.youtube\.com\/watch\?/,
    /^https?:\/\/(www\.)?youtube\.com\/playlist\?/,
  ];

  return patterns.some((p) => p.test(url.trim()));
}

/**
 * Sanitize a string to prevent path traversal and command injection.
 */
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[^a-zA-Z0-9_\-:.]/g, '');
}

/**
 * Convert seconds → MM:SS or HH:MM:SS.
 */
function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';

  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Convert YYYYMMDD → YYYY-MM-DD.
 */
function formatUploadDate(dateStr) {
  if (!dateStr || dateStr.length !== 8) return dateStr || 'Unknown';
  return `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
}

/**
 * Format a number with comma separators (e.g. 1234567 → "1,234,567").
 */
function formatNumber(num) {
  if (num === null || num === undefined) return '0';
  return Number(num).toLocaleString('en-US');
}

/**
 * Map a height value to a human-readable quality label.
 */
function getQualityLabel(height) {
  if (height >= 2160) return '4K';
  if (height >= 1440) return '2K';
  if (height >= 1080) return 'Full HD';
  if (height >= 720) return 'HD';
  if (height >= 480) return 'SD';
  if (height >= 360) return 'Low';
  return 'Very Low';
}

/**
 * Map a height value to a short quality string.
 */
function getQualityTag(height) {
  if (height >= 2160) return '2160p';
  if (height >= 1440) return '1440p';
  if (height >= 1080) return '1080p';
  if (height >= 720)  return '720p';
  if (height >= 480)  return '480p';
  if (height >= 360)  return '360p';
  if (height >= 240)  return '240p';
  if (height >= 144)  return '144p';
  return `${height}p`;
}

/**
 * Parse yt-dlp progress lines like:
 *   [download]  45.2% of 123.45MiB at 5.67MiB/s ETA 00:15
 *   [download]  45.2% of ~123.45MiB at 5.67MiB/s ETA 00:15
 */
function parseProgressLine(line) {
  const progressMatch = line.match(
    /\[download\]\s+([\d.]+)%\s+of\s+~?([\d.]+\w+)\s+at\s+([\d.]+\w+\/s)\s+ETA\s+([\d:]+)/
  );
  if (progressMatch) {
    return {
      progress: parseFloat(progressMatch[1]),
      totalSize: progressMatch[2],
      speed: progressMatch[3],
      eta: progressMatch[4],
      status: 'downloading',
    };
  }
  return null;
}

/**
 * Detect yt-dlp status lines for merging / post-processing.
 */
function detectStatus(line) {
  if (line.includes('[Merger]') || line.includes('[ffmpeg] Merging')) return 'merging';
  if (line.includes('[ExtractAudio]') || line.includes('[ffmpeg]')) return 'processing';
  if (line.includes('[download] 100%')) return 'processing';
  return null;
}

/**
 * Send an SSE event to all connected clients for a given downloadId.
 */
function broadcastProgress(downloadId, data) {
  downloadProgress.set(downloadId, data);

  const clients = sseClients.get(downloadId);
  if (clients) {
    const payload = `data: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) {
      res.write(payload);
    }
  }
}

/**
 * Schedule file deletion after a delay.
 */
function scheduleFileDeletion(filePath, delayMs = SCHEDULED_DELETE_MS) {
  setTimeout(() => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`[Cleanup] Deleted: ${path.basename(filePath)}`);
      }
    } catch (err) {
      console.error(`[Cleanup] Failed to delete ${filePath}:`, err.message);
    }
  }, delayMs);
}

/**
 * Clean up old files in the downloads directory.
 */
function cleanupDownloads() {
  if (!fs.existsSync(DOWNLOAD_DIR)) return;

  const now = Date.now();
  const files = fs.readdirSync(DOWNLOAD_DIR);

  for (const file of files) {
    const filePath = path.join(DOWNLOAD_DIR, file);
    try {
      const stat = fs.statSync(filePath);
      if (now - stat.mtimeMs > FILE_MAX_AGE_MS) {
        fs.unlinkSync(filePath);
        console.log(`[Cleanup] Removed old file: ${file}`);
      }
    } catch (err) {
      console.error(`[Cleanup] Error processing ${file}:`, err.message);
    }
  }
}

// ============================================================================
//  Ensure downloads directory exists
// ============================================================================

if (!fs.existsSync(DOWNLOAD_DIR)) {
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
  console.log('[Init] Created downloads directory');
}

// Run cleanup on startup and schedule recurring cleanup
cleanupDownloads();
setInterval(cleanupDownloads, FILE_CLEANUP_INTERVAL_MS);

// ============================================================================
//  Verify yt-dlp availability
// ============================================================================

const YT_DLP = getYtDlpPath();

if (!YT_DLP) {
  console.warn('⚠️  yt-dlp is not installed or not found on PATH.');
  console.warn('   Install it from: https://github.com/yt-dlp/yt-dlp');
  console.warn('   Windows:  winget install yt-dlp');
  console.warn('   macOS:    brew install yt-dlp');
  console.warn('   Linux:    sudo apt install yt-dlp  or  pip install yt-dlp');
} else {
  console.log(`[Init] yt-dlp found: ${YT_DLP}`);
}

// ============================================================================
//  API Routes
// ============================================================================

// ---------- POST /api/info ----------
// Fetch video metadata from YouTube
app.post('/api/info', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required.' });
    }
    if (!isValidYouTubeUrl(url)) {
      return res.status(400).json({ error: 'Invalid YouTube URL. Supported: youtube.com/watch, youtu.be, shorts, embed.' });
    }
    if (!YT_DLP) {
      return res.status(500).json({
        error: 'yt-dlp is not installed on this server.',
        help: 'Install yt-dlp from https://github.com/yt-dlp/yt-dlp',
      });
    }

    const info = await new Promise((resolve, reject) => {
      const args = ['--dump-json', '--no-download', '--no-warnings', url.trim()];
      const proc = spawn(YT_DLP, args, { timeout: 60000 });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
      proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

      proc.on('close', (code) => {
        if (code !== 0) {
          // Classify common yt-dlp errors
          if (stderr.includes('Video unavailable') || stderr.includes('Private video')) {
            return reject(new Error('This video is private or unavailable.'));
          }
          if (stderr.includes('Sign in to confirm your age') || stderr.includes('age-restricted')) {
            return reject(new Error('This video is age-restricted. Try providing cookies with yt-dlp.'));
          }
          if (stderr.includes('is not a valid URL') || stderr.includes('Unsupported URL')) {
            return reject(new Error('Unsupported or invalid URL.'));
          }
          return reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
        }

        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error('Failed to parse video metadata.'));
        }
      });

      proc.on('error', (err) => {
        reject(new Error(`Failed to run yt-dlp: ${err.message}`));
      });
    });

    // ---- Process raw formats ----
    const rawFormats = info.formats || [];

    // Filter out storyboards, manifests, and mhtml
    const filteredFormats = rawFormats.filter((f) => {
      if (!f.format_id) return false;
      if (f.format_note === 'storyboard') return false;
      if (f.protocol === 'mhtml') return false;
      if (f.ext === 'mhtml') return false;
      const vcodec = (f.vcodec || 'none').toLowerCase();
      const acodec = (f.acodec || 'none').toLowerCase();
      // Skip entries with no streams at all
      if (vcodec === 'none' && acodec === 'none') return false;
      return true;
    });

    // Separate audio-only and video formats
    const audioTracks = [];
    const videoFormats = [];

    for (const f of filteredFormats) {
      const hasVideo = f.vcodec && f.vcodec !== 'none';
      const hasAudio = f.acodec && f.acodec !== 'none';

      if (!hasVideo && hasAudio) {
        // Audio-only track
        audioTracks.push({
          id: f.format_id,
          language: f.language || 'und',
          name: f.format_note || f.language || 'Audio',
          ext: f.ext || 'webm',
          filesize: f.filesize || f.filesize_approx || null,
          acodec: f.acodec,
          abr: f.abr || f.tbr || null,
        });
      } else if (hasVideo) {
        const height = f.height || 0;
        videoFormats.push({
          formatId: f.format_id,
          ext: f.ext || 'mp4',
          quality: getQualityTag(height),
          qualityLabel: getQualityLabel(height),
          filesize: f.filesize || null,
          filesizeApprox: f.filesize_approx || f.filesize || null,
          hasAudio: hasAudio,
          hasVideo: true,
          vcodec: f.vcodec,
          acodec: hasAudio ? f.acodec : 'none',
          fps: f.fps || null,
          tbr: f.tbr || null,
          width: f.width || null,
          height: height,
        });
      }
    }

    // Sort video formats: prefer higher quality, then prefer formats with audio
    videoFormats.sort((a, b) => {
      if (b.height !== a.height) return b.height - a.height;
      // At the same height, prefer formats with audio
      if (a.hasAudio && !b.hasAudio) return -1;
      if (!a.hasAudio && b.hasAudio) return 1;
      // Then by bitrate
      return (b.tbr || 0) - (a.tbr || 0);
    });

    // Sort audio tracks by bitrate descending
    audioTracks.sort((a, b) => (b.abr || 0) - (a.abr || 0));

    // ---- Process subtitles ----
    const subtitles = {};
    if (info.subtitles) {
      for (const [lang, tracks] of Object.entries(info.subtitles)) {
        if (Array.isArray(tracks) && tracks.length > 0) {
          // Prefer vtt, fall back to the first available format
          const vttTrack = tracks.find((t) => t.ext === 'vtt') || tracks[0];
          subtitles[lang] = {
            name: vttTrack.name || lang.toUpperCase(),
            ext: vttTrack.ext || 'vtt',
          };
        }
      }
    }

    const automaticCaptions = {};
    if (info.automatic_captions) {
      for (const [lang, tracks] of Object.entries(info.automatic_captions)) {
        if (Array.isArray(tracks) && tracks.length > 0) {
          const vttTrack = tracks.find((t) => t.ext === 'vtt') || tracks[0];
          automaticCaptions[lang] = {
            name: `${vttTrack.name || lang.toUpperCase()} (auto)`,
            ext: vttTrack.ext || 'vtt',
          };
        }
      }
    }

    // ---- Build response ----
    const response = {
      id: info.id || '',
      title: info.title || 'Untitled',
      duration: formatDuration(info.duration),
      durationSeconds: info.duration || 0,
      uploadDate: formatUploadDate(info.upload_date),
      thumbnail: info.thumbnail || info.thumbnails?.[info.thumbnails.length - 1]?.url || '',
      channel: info.channel || info.uploader || 'Unknown',
      channelUrl: info.channel_url || info.uploader_url || '',
      viewCount: formatNumber(info.view_count),
      description: info.description || '',
      formats: videoFormats,
      subtitles,
      automaticCaptions,
      audioTracks,
    };

    res.json(response);
  } catch (err) {
    console.error('[/api/info] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ---------- POST /api/download ----------
// Start a download and return a downloadId for progress tracking
app.post('/api/download', (req, res) => {
  try {
    const { url, formatId, audioOnly, quality, ext, mergeAudio } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required.' });
    }
    if (!isValidYouTubeUrl(url)) {
      return res.status(400).json({ error: 'Invalid YouTube URL.' });
    }
    if (!YT_DLP) {
      return res.status(500).json({
        error: 'yt-dlp is not installed on this server.',
        help: 'Install yt-dlp from https://github.com/yt-dlp/yt-dlp',
      });
    }

    const downloadId = uuidv4();
    const outputTemplate = path.join(DOWNLOAD_DIR, `${downloadId}.%(ext)s`);
    const trimmedUrl = url.trim();

    let args = [];

    if (audioOnly) {
      // Audio-only extraction
      args = [
        '-x',
        '--audio-format', 'aac',
        '-o', outputTemplate,
        '--newline',
        '--no-warnings',
        trimmedUrl,
      ];
    } else if (formatId && mergeAudio !== false) {
      // Video format + best audio merged
      const outputFormat = sanitize(ext) || 'mp4';
      args = [
        '-f', `${sanitize(formatId)}+bestaudio/best`,
        '-o', outputTemplate,
        '--merge-output-format', outputFormat,
        '--newline',
        '--no-warnings',
        trimmedUrl,
      ];
    } else if (formatId) {
      // Specific format only (no merging)
      args = [
        '-f', sanitize(formatId),
        '-o', outputTemplate,
        '--newline',
        '--no-warnings',
        trimmedUrl,
      ];
    } else {
      // Default best quality
      args = [
        '-f', 'bestvideo+bestaudio/best',
        '-o', outputTemplate,
        '--merge-output-format', 'mp4',
        '--newline',
        '--no-warnings',
        trimmedUrl,
      ];
    }

    // Initialize progress
    broadcastProgress(downloadId, {
      progress: 0,
      speed: '0 B/s',
      eta: '--:--',
      status: 'downloading',
    });

    console.log(`[Download] Starting ${downloadId} — yt-dlp ${args.join(' ')}`);

    const proc = spawn(YT_DLP, args);

    proc.stdout.on('data', (chunk) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;

        // Try to parse progress
        const progress = parseProgressLine(line);
        if (progress) {
          broadcastProgress(downloadId, progress);
          continue;
        }

        // Detect status changes
        const status = detectStatus(line);
        if (status) {
          const current = downloadProgress.get(downloadId) || {};
          broadcastProgress(downloadId, { ...current, status, progress: current.progress || 100 });
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) console.error(`[Download:${downloadId}] stderr: ${text}`);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        // Find the downloaded file (extension may vary)
        const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.startsWith(downloadId));
        const filename = files.length > 0 ? files[0] : null;

        broadcastProgress(downloadId, {
          progress: 100,
          speed: '0 B/s',
          eta: '00:00',
          status: 'complete',
          filename,
        });

        console.log(`[Download] Complete: ${downloadId} → ${filename}`);
      } else {
        broadcastProgress(downloadId, {
          progress: 0,
          speed: '0 B/s',
          eta: '--:--',
          status: 'error',
          error: `yt-dlp exited with code ${code}`,
        });

        console.error(`[Download] Failed: ${downloadId} (exit code ${code})`);
      }
    });

    proc.on('error', (err) => {
      broadcastProgress(downloadId, {
        progress: 0,
        speed: '0 B/s',
        eta: '--:--',
        status: 'error',
        error: err.message,
      });
    });

    res.json({ downloadId });
  } catch (err) {
    console.error('[/api/download] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ---------- GET /api/progress/:downloadId ----------
// Server-Sent Events endpoint for real-time download progress
app.get('/api/progress/:downloadId', (req, res) => {
  const { downloadId } = req.params;

  // Validate downloadId format (UUID v4)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(downloadId)) {
    return res.status(400).json({ error: 'Invalid download ID.' });
  }

  // Set up SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  // Flush headers
  res.write('\n');

  // Send current state immediately if available
  const current = downloadProgress.get(downloadId);
  if (current) {
    res.write(`data: ${JSON.stringify(current)}\n\n`);
  }

  // Register this client
  if (!sseClients.has(downloadId)) {
    sseClients.set(downloadId, new Set());
  }
  sseClients.get(downloadId).add(res);

  // Keep-alive heartbeat every 15 seconds
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 15000);

  // Clean up on disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    const clients = sseClients.get(downloadId);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) {
        sseClients.delete(downloadId);
      }
    }
  });
});

// ---------- GET /api/file/:downloadId ----------
// Serve a downloaded file
app.get('/api/file/:downloadId', (req, res) => {
  const { downloadId } = req.params;

  // Validate downloadId format (UUID v4)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(downloadId)) {
    return res.status(400).json({ error: 'Invalid download ID.' });
  }

  // Find the file (extension can vary)
  const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.startsWith(downloadId));

  if (files.length === 0) {
    return res.status(404).json({ error: 'File not found. It may have been cleaned up.' });
  }

  const filename = files[0];
  const filePath = path.join(DOWNLOAD_DIR, filename);

  // Prevent path traversal (extra safety)
  if (!filePath.startsWith(DOWNLOAD_DIR)) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  // Determine MIME type
  const ext = path.extname(filename).toLowerCase();
  const mimeTypes = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.aac': 'audio/aac',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.opus': 'audio/opus',
    '.wav': 'audio/wav',
    '.flac': 'audio/flac',
    '.srt': 'text/plain',
    '.vtt': 'text/vtt',
  };

  const contentType = mimeTypes[ext] || 'application/octet-stream';

  // Get the original title from progress data (if available)
  const progressData = downloadProgress.get(downloadId);
  const downloadName = progressData?.originalTitle
    ? `${progressData.originalTitle}${ext}`
    : filename;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadName)}"`);

  const stat = fs.statSync(filePath);
  res.setHeader('Content-Length', stat.size);

  const stream = fs.createReadStream(filePath);
  stream.pipe(res);

  stream.on('end', () => {
    // Schedule file deletion after serving
    scheduleFileDeletion(filePath);
    console.log(`[File] Served ${filename}, scheduled for deletion in ${SCHEDULED_DELETE_MS / 60000} minutes`);
  });

  stream.on('error', (err) => {
    console.error(`[File] Stream error for ${filename}:`, err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Error streaming file.' });
    }
  });
});

// ---------- POST /api/subtitles ----------
// Download subtitles for a video
app.post('/api/subtitles', async (req, res) => {
  try {
    const { url, lang, format, auto } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required.' });
    }
    if (!isValidYouTubeUrl(url)) {
      return res.status(400).json({ error: 'Invalid YouTube URL.' });
    }
    if (!YT_DLP) {
      return res.status(500).json({
        error: 'yt-dlp is not installed on this server.',
        help: 'Install yt-dlp from https://github.com/yt-dlp/yt-dlp',
      });
    }

    const subLang = sanitize(lang) || 'en';
    const subFormat = sanitize(format) || 'vtt';
    const subId = uuidv4();
    const outputTemplate = path.join(DOWNLOAD_DIR, `sub_${subId}.%(ext)s`);
    const trimmedUrl = url.trim();

    let args;

    if (auto) {
      // Download auto-generated subtitles
      args = [
        '--write-auto-sub',
        '--sub-lang', subLang,
        '--sub-format', subFormat,
        '--convert-subs', subFormat,
        '--skip-download',
        '--no-warnings',
        '-o', outputTemplate,
        trimmedUrl,
      ];
    } else {
      // Download manual subtitles
      args = [
        '--write-sub',
        '--sub-lang', subLang,
        '--sub-format', subFormat,
        '--skip-download',
        '--no-warnings',
        '-o', outputTemplate,
        trimmedUrl,
      ];
    }

    console.log(`[Subtitles] Fetching ${subLang} subtitles for ${trimmedUrl}`);

    await new Promise((resolve, reject) => {
      const proc = spawn(YT_DLP, args, { timeout: 30000 });

      let stderr = '';
      proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

      proc.on('close', (code) => {
        if (code !== 0) {
          return reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
        }
        resolve();
      });

      proc.on('error', (err) => reject(err));
    });

    // Find the subtitle file
    const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.startsWith(`sub_${subId}`));

    if (files.length === 0) {
      return res.status(404).json({
        error: `No ${auto ? 'auto-generated ' : ''}subtitles found for language: ${subLang}`,
      });
    }

    const subFile = files[0];
    const subPath = path.join(DOWNLOAD_DIR, subFile);
    const subExt = path.extname(subFile).toLowerCase();

    const subMimeTypes = {
      '.vtt': 'text/vtt',
      '.srt': 'application/x-subrip',
      '.ass': 'text/x-ssa',
    };

    res.setHeader('Content-Type', subMimeTypes[subExt] || 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename="subtitles_${subLang}${subExt}"`);

    const stream = fs.createReadStream(subPath);
    stream.pipe(res);

    stream.on('end', () => {
      scheduleFileDeletion(subPath, 5 * 60 * 1000); // Delete after 5 minutes
    });

    stream.on('error', (err) => {
      console.error(`[Subtitles] Stream error: ${err.message}`);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Error reading subtitle file.' });
      }
    });
  } catch (err) {
    console.error('[/api/subtitles] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
//  Global Error Handler
// ============================================================================

app.use((err, req, res, _next) => {
  console.error(`[Error] ${err.message}`);
  res.status(500).json({ error: 'An internal server error occurred.' });
});

// ============================================================================
//  Start Server
// ============================================================================

app.listen(PORT, () => {
  const banner = `
  ╔══════════════════════════════════════════════════════╗
  ║                                                      ║
  ║     ▀▄▀ ▀█▀   █▀▄ █   █▀█   █▀▄ █▀▀ █▀▀ █▄▀       ║
  ║      █   ░█░   █▄▀ █▄▄ █▀▀   █▄▀ ██▄ ██▄ █░█       ║
  ║                                                      ║
  ║         YouTube Video Downloader  v1.0.0             ║
  ║                                                      ║
  ╠══════════════════════════════════════════════════════╣
  ║                                                      ║
  ║   🌐  Server:   http://localhost:${String(PORT).padEnd(5)}              ║
  ║   📁  Downloads: ./downloads/                        ║
  ║   🔧  yt-dlp:   ${YT_DLP ? '✅ Found' : '❌ Not found — install yt-dlp!'}${''.padEnd(YT_DLP ? 22 : 4)}║
  ║                                                      ║
  ╚══════════════════════════════════════════════════════╝
  `;

  console.log(banner);
});
