# Architecture

Codex USB Monitor is a USB serial data appliance. The Waveshare ESP32-S3-Touch-LCD-4.3B is not used as an HDMI monitor or USB graphics display; it runs its own firmware and renders the UI locally with LVGL.

```text
Host PC
  pc-bridge (Node.js)
    - mock or normalized Codex usage state
    - CPU/RAM/window/process stats
    - NDJSON state message every second
        |
        | USB-C cable, USB CDC serial
        v
ESP32-S3-Touch-LCD-4.3B
  firmware (Arduino + LVGL)
    - USB line reader
    - ArduinoJson parser
    - MonitorState model
    - LVGL dashboard
    - stale/offline detection
```

## Firmware

The firmware is split by responsibility:

| Path | Responsibility |
| --- | --- |
| `src/main.cpp` | boot, protocol handling, stale checks |
| `src/display/display_port.*` | Waveshare display/LVGL port initialization |
| `src/transport/usb_serial_transport.*` | USB CDC line buffering |
| `src/utils/json_parse.*` | `state`, `ping`, and `config` parsing |
| `src/model/monitor_state.*` | state structs and boot mock data |
| `src/ui/ui.*` | LVGL widgets and state rendering |
| `src/ui/theme.h` | colors, sizes, fonts, thresholds |

`display_port` uses `ESP32_Display_Panel`'s built-in `BOARD_WAVESHARE_ESP32_S3_TOUCH_LCD_4_3_B` board support. It does not hard-code LCD GPIO pins in the application.

## PC Bridge

The bridge is a Node.js app:

| Path | Responsibility |
| --- | --- |
| `src/index.js` | app lifecycle, serial selection, logging |
| `src/config.js` | `.env` parsing |
| `src/serialTransport.js` | serial open/write/read/reconnect |
| `src/stateAggregator.js` | combines Codex, Claude, and PC state |
| `src/mockCodex.js` | first-version mock Codex provider |
| `src/codexProvider.js` | Codex auth, polling, token refresh, and normalization |
| `src/claudeProvider.js` | Claude Code statusLine and macOS OAuth quota provider |
| `src/claudeIngestServer.js` | optional HTTP ingest for remote Claude Code statusLine JSON |
| `src/systemStats.js` | CPU/RAM/disk/network/uptime |
| `src/windowStats.js` | best-effort active window title on Linux/macOS |
| `platforms/linux/` | Linux `.env` template plus setup/start wrappers |
| `platforms/macos/` | macOS `.env` template plus setup/start wrappers |

Codex credentials and tokens stay on the PC. The ESP32 receives only normalized display state.

## Runtime Behavior

1. ESP32 boots, initializes the Waveshare display, and shows mock dashboard data.
2. ESP32 sends a JSON `ready` line on USB CDC.
3. PC bridge opens the selected serial port.
4. PC bridge sends one `state` JSON line per second.
5. ESP32 parses each complete line and updates the LVGL UI.
6. After the first live `state`, if 10 seconds pass without another valid `state`, the UI shows stale/offline.
7. JSON parse errors are reported over serial and the previous valid UI state remains visible.

## First-Version Boundary

Implemented:

- USB CDC only
- NDJSON only
- mock and real Codex usage
- Claude Code statusLine usage, optional macOS OAuth quota, and optional HTTP ingest
- real local PC stats where OS permissions allow
- Linux and macOS bridge wrappers with separate runtime config
- LVGL 800x480 dashboard
- stale/offline state

Intentionally not implemented:

- Wi-Fi
- MQTT
- WebSocket
- HTTP
- Home Assistant
- reading ChatGPT/Codex conversation content
- storing Codex tokens in firmware
