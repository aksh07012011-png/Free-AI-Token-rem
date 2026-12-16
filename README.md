# AI Quota HUD (MK-VII)

A lightweight (~20 MB RAM), zero-bloat Windows desktop telemetry HUD inspired by J.A.R.V.I.S. that tracks remaining usage limits and reset countdowns for **GitHub Copilot**, **Google Antigravity**, **Claude**, and **ChatGPT / Codex**.

![AI Quota HUD Preview](./assets/preview.png)

## Features
- **Central Holographic Reactor Core:** Live average capacity across all 4 AI tools with animated SVG telemetry rings.
- **4-Module Telemetry Grid:** Tracks remaining percentage and exact restore countdowns (`T-Xd Xh`) with local time hover tooltips.
- **Synthesized Sci-Fi Audio & Toast Alerts:** Built-in Web Audio chime synthesizer and Windows desktop notifications when a depleted quota resets.
- **Ultra-Lightweight:** Runs via a local Node.js poller and a borderless Microsoft Edge `--app` window (no heavy Electron runtime).

## Prerequisites
- **Windows 10 / 11** with **Node.js** and **Microsoft Edge**
- Authenticated local CLIs / sessions:
  - **GitHub Copilot:** GitHub CLI (`gh auth login`)
  - **Google Antigravity:** Antigravity CLI (`agy`)
  - **ChatGPT / Codex:** Codex CLI (`~/.codex/auth.json`)
  - **Claude:** Browser `sessionKey` cookie

## Quick Setup Example

```powershell
# 1. Clone the repository
git clone https://github.com
cd ai-quota-hud

# 2. Install dependencies
npm install

# 3. Configure your Claude session key
Copy-Item .env.example .env
# Open .env and paste your CLAUDE_SESSION_KEY value

# 4. Launch the floating HUD widget
wscript.exe start-widget.vbs
```

## Alert Controls
- **`ALERTS: OFF / ON`**: Click once in the HUD header to arm Web Audio chimes and Windows desktop notifications.
- **`TEST`**: Trigger a sample holographic chime and Windows toast notification anytime.
- **`SYNC`**: Force an immediate refresh across all four AI providers.
