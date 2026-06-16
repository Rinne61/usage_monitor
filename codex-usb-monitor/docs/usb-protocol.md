# USB Protocol

This project uses USB CDC serial, not Wi-Fi, MQTT, WebSocket, HTTP, HDMI, or a USB display protocol. Messages are newline-delimited JSON: one complete JSON object per line, terminated by `\n`.

Default serial settings:

| Parameter | Value |
| --- | --- |
| Baud | 115200 |
| Data bits | 8 |
| Stop bits | 1 |
| Parity | none |
| Flow control | none |
| Firmware line buffer | 4096 bytes |

## PC To ESP32

### `state`

Sent once per second by the PC bridge.

```json
{"type":"state","ts":"2026-05-12T12:34:56+09:00","codex":{"primary_used_percent":49,"primary_remaining_percent":51,"primary_reset_time":"16:49","secondary_used_percent":8,"secondary_remaining_percent":92,"secondary_reset_time":"12/05 - 09:01","credits_balance":0,"plan":"plus","rate_limit_reached_type":"OK","availability":"online","last_update_time":"2026-05-12T12:34:56+09:00"},"claude":{"primary_used_percent":22,"primary_remaining_percent":78,"primary_reset_time":"rolling 5h","secondary_used_percent":47,"secondary_remaining_percent":53,"secondary_reset_time":"rolling 7d","ctx_used_percent":12,"cache_hit_percent":74,"current_model":"Sonnet 4.6","plan":"pro","rate_limit_reached_type":"OK","availability":"online","last_update_time":"2026-05-12T12:34:56+09:00"},"pc":{"cpu_percent":23.5,"ram_percent":61.2,"active_window":"Firefox","disk_percent":42.5,"network_online":true,"uptime_seconds":3600,"screen_locked":false}}
```

Codex fields:

| Field | Meaning |
| --- | --- |
| `primary_used_percent` | 5h usage percent, 0-100 |
| `primary_remaining_percent` | 5h remaining percent, 0-100 |
| `primary_reset_time` | 5h reset display string |
| `secondary_used_percent` | weekly usage percent, 0-100 |
| `secondary_remaining_percent` | weekly remaining percent, 0-100 |
| `secondary_reset_time` | weekly reset display string |
| `plan` | plan name |
| `credits_balance` | credits balance |
| `rate_limit_reached_type` | `OK`, warning, or limited status |
| `availability` | provider availability |
| `last_update_time` | provider update timestamp |

Claude fields (populated from Claude Code's `statusLine` JSON; see
[install/linux.md](install/linux.md), [install/macos.md](install/macos.md), and
pc-bridge platform `.env.example` files for the hook):

| Field | Meaning |
| --- | --- |
| `primary_used_percent` | 5h rolling window usage percent, 0-100 |
| `primary_remaining_percent` | 5h rolling window remaining percent, 0-100 |
| `primary_reset_time` | descriptive string (`rolling 5h` — Claude Code does not expose a reset timestamp) |
| `secondary_used_percent` | 7d rolling window usage percent, 0-100 |
| `secondary_remaining_percent` | 7d rolling window remaining percent, 0-100 |
| `secondary_reset_time` | descriptive string (`rolling 7d`) |
| `ctx_used_percent` | current conversation context window usage, 0-100 |
| `cache_hit_percent` | cache read / (cache read + cache create + input) for the last request |
| `current_model` | model display name with leading `Claude ` stripped (e.g. `Sonnet 4.6`) |
| `plan` | plan name (`pro`) |
| `rate_limit_reached_type` | `OK` or `LIMITED` |
| `availability` | `online` / `stale (CC closed)` / `offline: <reason>` |
| `last_update_time` | timestamp the bridge last refreshed the cache from disk |

PC fields:

| Field | Meaning |
| --- | --- |
| `cpu_percent` | CPU usage percent |
| `ram_percent` | RAM usage percent |
| `active_window` | best-effort active window title. Linux/X11 uses `xprop`; macOS uses `osascript`; empty string when detection is unavailable or denied |
| `disk_percent` | optional main disk usage percent |
| `network_online` | optional network status |
| `uptime_seconds` | optional host uptime |
| `screen_locked` | desktop lock state (`true`/`false`/`null`). When `true` the firmware sets backlight to 0; when `false` it restores `DISPLAY_BRIGHTNESS`. `null` means detection unavailable on this platform — the firmware retains the last known value. |

### `ping`

```json
{"type":"ping","ts":"2026-05-12T12:34:56+09:00"}
```

The firmware replies with `ack`. Ping does not replace `state` for stale detection; the display goes stale when no valid `state` has arrived for 10 seconds after live mode has started.

### `config`

```json
{"type":"config","ts":"2026-05-12T12:34:56+09:00","brightness":80,"theme":"dark"}
```

The firmware currently applies `brightness` and acknowledges the message. `theme` is reserved.

## ESP32 To PC

### `ready`

Sent at boot and repeated every 30 seconds until the first live state is received.

```json
{"type":"ready","device":"esp32-s3-4.3b","fw":"0.1.0"}
```

### `ack`

```json
{"type":"ack","ts":"2026-05-12T12:34:56+09:00"}
```

### `error`

```json
{"type":"error","message":"json parse failed: InvalidInput"}
```

The firmware keeps the last valid state when parsing fails.

## Framing Rules

- Always send UTF-8 JSON plus one trailing `\n`.
- Do not send partial JSON as a complete line.
- `\r` is ignored by the firmware line reader.
- If a line exceeds 4096 bytes, the firmware discards the line and returns an `error`.
- Debug logs use a `[DBG]` prefix; machine-readable firmware messages are JSON lines.
