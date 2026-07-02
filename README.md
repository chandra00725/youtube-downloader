# 🎬 YTGrab — Premium YouTube Video Downloader

A modern, premium-looking YouTube video downloader with a stunning UI. Download videos in 4K, Full HD, extract audio, and grab subtitles — all from a beautiful glassmorphic interface.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## ✨ Features

- 🎥 **Video Downloads** — 4K, 1080p, 720p, 480p, 360p in MP4, WebM, MKV, FLV
- 🎵 **Audio Extraction** — AAC, MP3, Opus, FLAC with quality selection
- 📝 **Subtitles** — Manual & auto-generated in SRT/VTT
- 🌗 **Dark/Light Theme** — Gorgeous theme toggle with persistence
- 📊 **Real-Time Progress** — SSE-based live download progress with speed & ETA
- 📱 **Responsive Design** — Works beautifully on desktop, tablet, and mobile
- 🔒 **Secure** — Input validation, rate limiting, path traversal protection
- 🧹 **Auto Cleanup** — Temporary files are automatically deleted

---

## 📋 Prerequisites

Before running this project, make sure you have:

1. **Node.js** (v18 or higher) — [Download](https://nodejs.org/)
2. **yt-dlp** — [Download](https://github.com/yt-dlp/yt-dlp)
3. **FFmpeg** (optional, for merging audio+video) — [Download](https://ffmpeg.org/)

### Install yt-dlp

```bash
# Windows (using winget)
winget install yt-dlp

# Windows (using chocolatey)
choco install yt-dlp

# macOS
brew install yt-dlp

# Linux (pip)
pip install yt-dlp
```

### Install FFmpeg

```bash
# Windows (using winget)
winget install FFmpeg

# Windows (using chocolatey)
choco install ffmpeg

# macOS
brew install ffmpeg

# Linux
sudo apt install ffmpeg
```

---

## 🚀 Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/youtube-downloader.git
cd youtube-downloader
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start the server

```bash
npm start
```

### 4. Open in browser

```
http://localhost:3000
```

---

## 📁 Project Structure

```
youtube-downloader/
├── public/
│   ├── index.html      # Frontend HTML
│   ├── style.css       # Premium CSS with glassmorphism & animations
│   └── script.js       # Frontend application logic
├── server.js           # Express.js backend with yt-dlp integration
├── package.json        # Node.js dependencies
├── .gitignore          # Git ignore rules
├── LICENSE             # MIT License
└── README.md           # This file
```

---

## 🔧 Configuration

You can configure the server using environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port number |

Example:

```bash
PORT=8080 npm start
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/info` | Fetch video metadata |
| `POST` | `/api/download` | Start a video/audio download |
| `GET` | `/api/progress/:id` | SSE stream for download progress |
| `GET` | `/api/file/:id` | Download the processed file |
| `POST` | `/api/subtitles` | Download subtitles |

---

## 🛡️ Security Features

- **URL Validation** — Only genuine YouTube URLs are accepted
- **Rate Limiting** — 100 requests per 15 minutes per IP
- **Input Sanitization** — Prevents command injection & path traversal
- **UUID Download IDs** — Secure, unpredictable file references
- **Auto Cleanup** — Files are deleted after 30 minutes

---

## ⚠️ Disclaimer

This tool is intended for personal use only. Please respect YouTube's Terms of Service and copyright laws. Only download content that you have the right to access.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

## 🤝 Contributing

Contributions are welcome! Feel free to:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request
