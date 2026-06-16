# macOS Install

This guide assumes the ESP32 is attached to the same Mac that runs `pc-bridge`.

## 1. Install System Tools

Install Xcode command line tools:

```bash
xcode-select --install
```

Install Node.js 18+, Python 3, and PlatformIO through your preferred package
manager. With Homebrew:

```bash
brew install node python platformio
```

Verify:

```bash
node --version
npm --version
pio --version
```

If `node --version` is below 18, install a newer Node.js before running the
bridge.

## 2. Find The Serial Port

Reconnect the ESP32 and list serial devices:

```bash
ls /dev/cu.usb*
pio device list
```

Common paths look like:

```text
/dev/cu.usbmodem*
/dev/cu.usbserial*
```

Use `/dev/cu.*` rather than `/dev/tty.*` for the bridge.

## 3. Build And Upload Firmware

```bash
cd codex-usb-monitor/firmware
pio run
pio run -t upload
```

If upload fails, close serial monitors and retry the BOOT/RESET sequence from
[setup-waveshare-4.3b.md](../setup-waveshare-4.3b.md).

## 4. Install The macOS Bridge

```bash
cd codex-usb-monitor/pc-bridge
npm run setup:macos
```

This installs Node dependencies and creates:

```text
pc-bridge/platforms/macos/.env
```

Edit that file. Common values:

```ini
SERIAL_PORT=/dev/cu.usbmodem1101
MOCK_MODE=false
CODEX_DATA_ENABLED=true
CODEX_HOME_PATH=~/.codex
CLAUDE_DATA_ENABLED=true
CLAUDE_DATA_SOURCE=statusline
```

Run:

```bash
npm run start:macos
```

The startup log prints the exact config file path loaded through
`BRIDGE_ENV_FILE`.

## 5. Claude Code StatusLine

Register the bundled hook in `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node /absolute/path/to/codex-usb-monitor/pc-bridge/tools/claude-statusline-usage-monitor.js"
  }
}
```

Restart Claude Code. The hook writes:

```text
~/.cache/codex-usb-monitor/claude-usage.json
```

The macOS bridge reads that file when `CLAUDE_DATA_SOURCE=statusline`.

## 6. Optional Claude OAuth Quota Mode

macOS can also read Claude Code OAuth credentials from Keychain and query the
Claude Code OAuth usage endpoint for subscription quota windows.

In `pc-bridge/platforms/macos/.env`:

```ini
CLAUDE_DATA_SOURCE=auto
```

`auto` prefers fresh statusLine data and falls back to OAuth quota data when
the statusLine cache is missing or stale. Use `oauth` only if you intentionally
want quota-only data.

## 7. Lock Detection

`PC_DETECT_LOCK=true` uses the native `ioreg` session flag first, then falls
back to `python3 + Quartz` if needed. If lock state is unavailable on your Mac,
the bridge sends `null` and the firmware keeps the last brightness state.

Active window detection uses `osascript`. If macOS blocks access, grant
Accessibility permission to Terminal, Ghostty, iTerm, VS Code, or whichever app
launches the bridge.

To disable lock dimming:

```ini
PC_DETECT_LOCK=false
```

## Troubleshooting

- No serial port: reconnect the board, use a data-capable USB-C cable, and run
  `pio device list`.
- Upload fails: close `pio device monitor`, Arduino Serial Monitor, or another
  `pc-bridge` process using the port.
- Bridge opens the wrong port: set `SERIAL_PORT` explicitly in
  `pc-bridge/platforms/macos/.env`.
- Claude OAuth mode fails: confirm Claude Code is logged in on the Mac and
  that Keychain contains Claude Code credentials.
