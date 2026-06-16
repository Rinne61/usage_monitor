# PC Bridge

Node.js bridge that sends Codex usage and local PC status to the ESP32 over USB CDC serial as NDJSON.

## Install

```bash
npm install
cp .env.example .env
```

## Configure

```ini
SERIAL_PORT=COM5
SERIAL_BAUD=115200
MOCK_MODE=true
```

Leave `SERIAL_PORT` empty to list ports and choose interactively.

Useful variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `SERIAL_PORT` | empty | serial path, for example `COM5` |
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
| `CLAUDE_INGEST_TOKEN` | empty | optional bearer / `X-Claude-Usage-Token` token for HTTP ingest |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

## Run

```bash
npm start
```

Expected logs:

```text
[INFO ] ... Serial port connected: COM5
[INFO ] ... sent #1 | 5h 49% | weekly 8% | CPU 23.5% | RAM 61.2% | Codex windows 2 | active "Codex - project-a"
```

## Data Collection

- Codex data is mock by default.
- `codexProvider.js` exposes `normalizeCodexState()` for future `codex-ha-bridge` or local file integration.
- Claude Code data comes from `tools/claude-statusline-usage-monitor.js`, which can write the local cache file and optionally post the same JSON to the bridge's `/claude/status` ingest endpoint.
- On macOS, `CLAUDE_DATA_SOURCE=oauth` reads Claude Code credentials from Keychain and queries Anthropic's OAuth usage endpoint for 5h / 7d quota windows.
- CPU/RAM/disk/network/uptime come from `systeminformation`.
- process checks use `ps-list`.
- The bridge reads only process names and system counters; it does not read conversation contents.

## Troubleshooting

### Serial Open Fails

- close PlatformIO monitor, Arduino monitor, PuTTY, or other serial programs
- close any old `pc-bridge` / `node src/index.js` process already using the same port
- verify `.env` `SERIAL_PORT`
- use a data-capable USB cable

### No Ports Listed

- reconnect the ESP32
- run `pio device list`
- check Device Manager on Windows
- on Linux, add your user to `dialout`
