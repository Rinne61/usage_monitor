# Codex USB Monitor

Desktop Codex usage dashboard for Waveshare ESP32-S3-Touch-LCD-4.3B / 4.3S3-B.

![Codex USB Monitor dashboard running on Waveshare ESP32-S3-Touch-LCD-4.3B](docs/assets/dashboard-example.jpg)

This is not an HDMI secondary display. The PC does not render pixels to the screen. The ESP32 runs firmware, receives JSON over USB CDC serial, and renders its own LVGL UI.

The USB-C cable has two jobs:

- firmware upload
- runtime NDJSON state transfer over USB serial

## Architecture

```text
PC bridge / Codex collector / PC stats
        |
        | USB CDC serial, one JSON object per line
        v
ESP32-S3 firmware / ArduinoJson / LVGL dashboard
```

First version is USB-only. Wi-Fi, MQTT, WebSocket, HTTP, and Home Assistant are intentionally not implemented.

## Project Tree

```text
codex-usb-monitor/
  README.md
  docs/
    assets/
      dashboard-example.jpg
    install/
      linux.md
      macos.md
    privacy-and-security.md
    architecture.md
    usb-protocol.md
    setup-waveshare-4.3b.md
  firmware/
    platformio.ini
    boards/waveshare_esp32_s3_touch_lcd_4_3b.json
    src/
      main.cpp
      config.example.h
      config.h
      display/
      ui/
      model/
      transport/
      utils/
  pc-bridge/
    package.json
    .env.example
    src/
      index.js
      serialTransport.js
      stateAggregator.js
      mockCodex.js
      codexProvider.js
      claudeProvider.js
      claudeIngestServer.js
      systemStats.js
      windowStats.js
      config.js
    platforms/
      linux/
        .env.example
        install.sh
        start.sh
      macos/
        .env.example
        install.sh
        start.sh
    tools/
      claude-statusline-usage-monitor.js
  tools/sample_payloads/
```

## Install Guides

Use the system-specific guide for the host that will run `pc-bridge`:

- [Linux install](docs/install/linux.md)
- [macOS install](docs/install/macos.md)

Both versions share the same bridge source code and keep separate runtime
configuration under `pc-bridge/platforms/<system>/.env`.

## Open Source And Security

- License: [MIT](../LICENSE)
- Third party notices: [../THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)
- Contributing: [../CONTRIBUTING.md](../CONTRIBUTING.md)
- Security policy: [../SECURITY.md](../SECURITY.md)
- Privacy and security boundaries: [docs/privacy-and-security.md](docs/privacy-and-security.md)

## Firmware

Install PlatformIO:

```bash
pip install platformio
```

Build:

```bash
cd codex-usb-monitor/firmware
pio run
```

Upload:

```bash
pio run -t upload
```

View ESP32 logs:

```bash
pio device monitor
```

The firmware enables PSRAM, USB CDC on boot, LVGL v8.x, ArduinoJson, and the official `ESP32_Display_Panel` Waveshare 4.3B board support. It starts with mock UI data, switches to live data on the first `state` message, and shows stale/offline after 10 seconds without a new valid `state`.

## PC Bridge

Install the bridge version for your host OS:

```bash
cd codex-usb-monitor/pc-bridge
npm run setup:linux   # Linux: choose this on Linux
npm run setup:macos   # macOS: choose this on macOS
```

Configure the generated platform file:

```text
pc-bridge/platforms/linux/.env
pc-bridge/platforms/macos/.env
```

Run:

```bash
npm run start:linux   # Linux
npm run start:macos   # macOS
```

The bridge loads the platform file through `BRIDGE_ENV_FILE` and prints the
resolved config path on startup. The generic flow still works if you want one
manual config file: copy `pc-bridge/.env.example` to `pc-bridge/.env`, then run
`npm start`.

Example Linux `.env`:

```ini
SERIAL_PORT=/dev/ttyACM0
SERIAL_BAUD=115200
MOCK_MODE=false
CODEX_DATA_ENABLED=true
CODEX_HOME_PATH=~/.codex
```

Example macOS `.env`:

```ini
SERIAL_PORT=/dev/cu.usbmodem1101
SERIAL_BAUD=115200
MOCK_MODE=false
CODEX_DATA_ENABLED=true
CODEX_HOME_PATH=~/.codex
```

If `SERIAL_PORT` is empty, the bridge lists available serial ports and asks you to choose one.

The bridge sends one `state` message per second. With `MOCK_MODE=false`, Codex usage is read from the local Codex login on the PC; CPU/RAM/window/process status is still collected locally.

## Link Check

1. ESP32 screen shows mock Codex Monitor UI after boot.
2. PC bridge logs `Serial port connected`.
3. PC bridge logs `sent #...` every second.
4. ESP32 UI values update every second.
5. Stop the PC bridge; after 10 seconds the ESP32 shows stale/offline.

## USB Protocol

PC to ESP32:

```json
{"type":"state","ts":"...","codex":{},"pc":{}}
{"type":"ping","ts":"..."}
{"type":"config","ts":"...","brightness":80,"theme":"dark"}
```

ESP32 to PC:

```json
{"type":"ready","device":"esp32-s3-4.3b","fw":"0.1.0"}
{"type":"ack","ts":"..."}
{"type":"error","message":"json parse failed"}
```

See [docs/usb-protocol.md](docs/usb-protocol.md).

## Codex Data

Real Codex usage is collected on the PC bridge, not on the ESP32. The bridge reads `~/.codex/auth.json` created by Codex login and calls the same Codex usage endpoint used by `codex-ha-bridge`.

Recommended real-data config:

```ini
MOCK_MODE=false
CODEX_DATA_ENABLED=true
CODEX_HOME_PATH=~/.codex
CODEX_FALLBACK_TO_MOCK=false
```

If your Codex auth file does not contain `tokens.access_token`, set `CODEX_ACCESS_TOKEN` in the active platform `.env` as a PC-only fallback. Never put this token in ESP32 firmware.

Codex tokens or login credentials must stay on the PC. Do not put them in ESP32 firmware.

## Claude Code Data

Claude Code usage (5h / 7d rate-limit windows, current context window %, cache hit rate, model) reaches the bridge through the official `statusLine` hook — **no extra API calls, no token cost**.

For macOS users who mainly care about subscription quota windows, the bridge can also use Claude Code OAuth credentials from macOS Keychain and query Anthropic's OAuth usage endpoint. This follows the same idea used by `claude-hub`'s quota monitor. It is for Claude Code credentials, not a general Claude Desktop app API.

### Same-Machine Setup

Use this when Claude Code and `pc-bridge` run on the same Mac/Linux/Windows machine.

1. Register the bundled Node hook in `~/.claude/settings.json`.

   macOS / Linux:

   ```json
   {
     "statusLine": {
       "type": "command",
       "command": "node /path/to/codex-usb-monitor/pc-bridge/tools/claude-statusline-usage-monitor.js"
     }
   }
   ```

   Windows:

   ```json
   {
     "statusLine": {
       "type": "command",
       "command": "node C:\\path\\to\\codex-usb-monitor\\pc-bridge\\tools\\claude-statusline-usage-monitor.js"
     }
   }
   ```

   The script reads Claude Code's status JSON on stdin, atomic-writes it to `~/.cache/codex-usb-monitor/claude-usage.json`, and prints a compact one-line status string so Claude Code's status bar still works.

2. Restart Claude Code. The cache file starts updating each time the status bar refreshes.

In the active platform `.env`:

```ini
CLAUDE_DATA_ENABLED=true
CLAUDE_DATA_SOURCE=statusline
CLAUDE_USAGE_FILE=
CLAUDE_STALE_MS=60000
CLAUDE_FALLBACK_TO_MOCK=false
```

Leave `CLAUDE_USAGE_FILE` empty to use the default cache path. Set it only if you configured `CLAUDE_USAGE_OUTPUT_FILE` for the hook.

### macOS OAuth Quota Setup

Use this when the ESP32 and bridge run on your Mac, and you want Claude subscription quota windows without relying on a running statusLine hook.

Requirements:

- Claude Code is installed and logged in on the Mac.
- The bridge process can access the Claude Code credential in macOS Keychain.
- Network access to `https://api.anthropic.com/api/oauth/usage` is available.

In `pc-bridge/platforms/macos/.env`:

```ini
CLAUDE_DATA_ENABLED=true
CLAUDE_DATA_SOURCE=oauth
CLAUDE_OAUTH_POLL_SECONDS=60
CLAUDE_FALLBACK_TO_MOCK=false
```

Set `CLAUDE_DATA_SOURCE=auto` if you want to prefer statusLine when it is fresh, then fall back to OAuth quota when the statusLine cache is missing or stale.

The OAuth quota response can populate the 5h and 7d bars. It does not include current context-window usage or cache-hit rate, so those remain `0` / `?` unless the statusLine cache is also available as an overlay.

### Mac Frontend, Bridge On Another Machine

Use this when Claude Code runs on a Mac, but the ESP32/bridge stays attached to a Linux or Windows box.

On the bridge machine, enable the HTTP ingest endpoint in its active platform `.env`:

```ini
CLAUDE_DATA_ENABLED=true
CLAUDE_INGEST_ENABLED=true
CLAUDE_INGEST_HOST=0.0.0.0
CLAUDE_INGEST_PORT=8765
CLAUDE_INGEST_TOKEN=choose-a-long-random-token
```

Start the bridge, then register this on the Mac in `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "env CLAUDE_USAGE_POST_URL=http://BRIDGE_HOST_OR_IP:8765/claude/status CLAUDE_USAGE_POST_TOKEN=choose-a-long-random-token node /path/to/codex-usb-monitor/pc-bridge/tools/claude-statusline-usage-monitor.js"
  }
}
```

The hook still writes a local Mac cache file, then also posts the same JSON to the bridge. The bridge writes it into its configured `CLAUDE_USAGE_FILE`, so the firmware does not need any changes.

### Desktop App Boundary

The source for these Claude usage fields is Claude Code's `statusLine` JSON. A regular Claude Desktop chat window does not update this project's `claude-usage.json` by itself. If you stop using Claude Code entirely, the bridge can keep showing the last cached state until it becomes stale, but it cannot derive the 5h / 7d Claude Code windows from the normal Desktop app without another data source.

On macOS, `CLAUDE_DATA_SOURCE=oauth` is that other data source for Claude Code subscription quota windows. It still depends on Claude Code OAuth credentials in Keychain; it is not reading quota from the regular Claude Desktop chat app.

The practical migration choices are:

- run `pc-bridge` on the Mac and keep the statusLine hook there;
- keep `pc-bridge` on Linux and post the Mac statusLine JSON to it with `CLAUDE_INGEST_*`;
- set `CLAUDE_FALLBACK_TO_MOCK=true` if you only want the screen layout to stay populated while using Claude Desktop without Claude Code data.

When Claude Code is not running the cache file ages past `CLAUDE_STALE_MS` and the Claude page shows `stale (CC closed)`; the Codex page and PC stats continue refreshing normally.

`rate_limits.{five_hour,seven_day}` are populated for Pro / Max subscribers only — API-key users will see those fields empty.

## UI Pages

The 800x480 dashboard is a two-tab layout. Tap a tab or swipe horizontally inside the content area to switch.

- **Codex**: 5h Usage and Weekly Usage progress bars; plan badge, Limit, Credits, Availability.
- **Claude**: 5h and 7d Usage bars; model badge, `ctx` mini-bar, cache hit rate, Limit, Availability.

The bottom PC stats bar (active window, CPU, RAM) is global — shared across pages.

## Auto-Brightness From Desktop Lock

The bridge detects desktop lock state every tick and emits `pc.screen_locked`. The firmware reacts to transitions:

- locked (`Win+L`, GNOME / KDE / lock-screen on macOS): backlight goes to 0 — screen physically dark.
- unlocked: backlight returns to `DISPLAY_BRIGHTNESS` (default 80).

Detection uses `loginctl LockedHint` (cross-DE on systemd) with `org.gnome.ScreenSaver` / `org.freedesktop.ScreenSaver` DBus as a fallback on Linux; `ioreg` with a Quartz fallback on macOS.

Set `PC_DETECT_LOCK=false` in the active platform `.env` to disable. When detection returns `null` (unsupported platform / probe failed) the firmware keeps the last known state instead of guessing.

## Common Issues

### No COM Port

- use a data-capable USB-C cable
- run `pio device list`
- close other serial tools
- on Linux, add your user to `dialout`

### Upload Fails

- hold `BOOT`, press/release `RESET`, release `BOOT`, upload again
- try a lower upload speed
- make sure the port is not open in `pio device monitor`

### Screen Is Black

- verify `pio run` uses `Waveshare ESP32-S3-Touch-LCD-4.3B`
- check PSRAM settings in `platformio.ini`
- reset after upload

### LVGL Build Fails

- use the configured Arduino-ESP32 3.x PlatformIO platform
- keep LVGL on v8.x
- run `pio run -t clean && pio run`

### PSRAM Not Enabled

Check:

```ini
board_build.psram_type = opi
board_build.arduino.memory_type = qio_opi
-DBOARD_HAS_PSRAM
```

### Serial Port Busy

Only one process can open the port. Close Arduino Monitor, PlatformIO monitor, PuTTY, screen, or the PC bridge before opening another.

### JSON Too Long Or Parse Fails

- one JSON object per line
- newline terminator required
- line length must stay under 4096 bytes
- firmware keeps the previous valid state on parse failure
