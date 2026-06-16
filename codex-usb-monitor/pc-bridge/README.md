# PC Bridge

Node.js bridge that sends Codex usage and local PC status to the ESP32 over USB CDC serial as NDJSON.

## Install

Use a platform wrapper when you want Linux and macOS configs to coexist:

```bash
npm run setup:linux   # choose on Linux
npm run setup:macos   # choose on macOS
```

Those commands install dependencies and create one of:

```text
platforms/linux/.env
platforms/macos/.env
```

Generic single-config setup is still supported:

```bash
npm install
cp .env.example .env
```

## Configure

Linux:

```ini
SERIAL_PORT=/dev/ttyACM0
SERIAL_BAUD=115200
MOCK_MODE=false
```

macOS:

```ini
SERIAL_PORT=/dev/cu.usbmodem1101
SERIAL_BAUD=115200
MOCK_MODE=false
```

Leave `SERIAL_PORT` empty to list ports and choose interactively.

Useful variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BRIDGE_ENV_FILE` | empty | config file relative to `pc-bridge/`; platform wrappers set this |
| `SERIAL_PORT` | empty | serial path, for example `/dev/ttyACM0` or `/dev/cu.usbmodem1101` |
| `SERIAL_BAUD` | `115200` | must match firmware |
| `AUTO_SELECT_FIRST_PORT` | `false` | use first detected port in noninteractive runs |
| `MOCK_MODE` | `true` | generate mock Codex usage |
| `CODEX_DATA_ENABLED` | `false` | try real Codex state file |
| `CODEX_STATE_FILE` | empty | explicit JSON file to normalize |
| `CODEX_REQUEST_TIMEOUT_MS` | `10000` | abort Codex HTTP requests before they can stall serial updates |
| `CLAUDE_DATA_ENABLED` | `false` | read Claude Code usage from `CLAUDE_USAGE_FILE` |
| `CLAUDE_DATA_SOURCE` | `statusline` | `statusline`, `oauth`, or `auto` |
| `CLAUDE_USAGE_FILE` | `~/.cache/codex-usb-monitor/claude-usage.json` | JSON written by the Claude Code statusLine hook |
| `CLAUDE_OAUTH_POLL_SECONDS` | `60` | poll interval for macOS Claude Code OAuth quota mode |
| `CLAUDE_OAUTH_REQUEST_TIMEOUT_MS` | `10000` | timeout for Anthropic OAuth usage requests |
| `CLAUDE_INGEST_ENABLED` | `false` | receive Claude Code statusLine JSON over HTTP |
| `CLAUDE_INGEST_HOST` | `127.0.0.1` | bind address for HTTP ingest; use `0.0.0.0` only on trusted LANs |
| `CLAUDE_INGEST_PORT` | `8765` | HTTP ingest port |
| `CLAUDE_INGEST_TOKEN` | empty | bearer / `X-Claude-Usage-Token` token for HTTP ingest; required when host is not loopback |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

## Run

Platform wrappers:

```bash
npm run start:linux   # Linux
npm run start:macos   # macOS
```

Generic single-config run:

```bash
npm start
```

Expected logs:

```text
[INFO ] ... Config file: /path/to/codex-usb-monitor/pc-bridge/platforms/linux/.env
[INFO ] ... Serial port connected: /dev/ttyACM0
[INFO ] ... sent #1 | codex 5h/wk 49%/8% | claude 5h/7d 22%/47% ctx 12% | CPU 23.5% RAM 61.2%
```

## Data Collection

- Codex data is mock by default.
- `codexProvider.js` exposes `normalizeCodexState()` for future `codex-ha-bridge` or local file integration.
- Claude Code data comes from `tools/claude-statusline-usage-monitor.js`, which can write the local cache file and optionally post the same JSON to the bridge's `/claude/status` ingest endpoint.
- On macOS, `CLAUDE_DATA_SOURCE=oauth` reads Claude Code credentials from Keychain and queries Anthropic's OAuth usage endpoint for 5h / 7d quota windows.
- CPU/RAM/disk/network/uptime come from `systeminformation`.
- active window titles are best-effort: Linux uses X11 `xprop`; macOS uses `osascript` and may require Accessibility permission for Terminal or your launcher.
- The bridge reads only process names and system counters; it does not read conversation contents.

## Troubleshooting

### Serial Open Fails

- close PlatformIO monitor, Arduino monitor, PuTTY, or other serial programs
- close any old `pc-bridge` / `node src/index.js` process already using the same port
- verify the active platform `.env` `SERIAL_PORT`
- use a data-capable USB cable

### No Ports Listed

- reconnect the ESP32
- run `pio device list`
- on Linux, add your user to `dialout`
- on macOS, use `/dev/cu.*` instead of `/dev/tty.*`
