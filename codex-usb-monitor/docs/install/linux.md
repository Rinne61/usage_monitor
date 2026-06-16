# Linux Install

This guide assumes the ESP32 is attached to the same Linux machine that runs
`pc-bridge`.

## 1. Install System Tools

Install Node.js 18+, Python 3, and PlatformIO. On Debian/Ubuntu-like systems:

```bash
sudo apt update
sudo apt install -y nodejs npm python3 python3-pip python3-venv git build-essential dbus-user-session x11-utils
python3 -m pip install --user platformio
```

Verify:

```bash
node --version
npm --version
pio --version
```

If `node --version` is below 18, install a newer Node.js through your normal
Node version manager or distribution channel.

## 2. Enable Serial Access

Most Linux desktops expose the ESP32 as `/dev/ttyACM0` or `/dev/ttyUSB0`.

```bash
sudo usermod -aG dialout "$USER"
```

Log out and back in after changing group membership. Then reconnect the board:

```bash
pio device list
```

## 3. Build And Upload Firmware

```bash
cd codex-usb-monitor/firmware
pio run
pio run -t upload
```

If upload fails, close serial monitors and retry the BOOT/RESET sequence from
[setup-waveshare-4.3b.md](../setup-waveshare-4.3b.md).

## 4. Install The Linux Bridge

```bash
cd codex-usb-monitor/pc-bridge
npm run setup:linux
```

This installs Node dependencies and creates:

```text
pc-bridge/platforms/linux/.env
```

Edit that file. Common values:

```ini
SERIAL_PORT=/dev/ttyACM0
MOCK_MODE=false
CODEX_DATA_ENABLED=true
CODEX_HOME_PATH=~/.codex
CLAUDE_DATA_ENABLED=true
CLAUDE_DATA_SOURCE=statusline
```

Run:

```bash
npm run start:linux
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

The Linux bridge reads that file when `CLAUDE_DATA_SOURCE=statusline`.

## 6. Lock Detection

`PC_DETECT_LOCK=true` uses:

- `loginctl` on systemd sessions
- GNOME/KDE/Freedesktop ScreenSaver DBus as fallback

Active window detection is best-effort and uses X11 `xprop` from `x11-utils`.
On Wayland sessions it may return an empty string unless your desktop exposes a
compatible XWayland active-window property.

If your desktop does not expose lock state reliably, set:

```ini
PC_DETECT_LOCK=false
```

## Troubleshooting

- No serial port: reconnect the board, use a data-capable USB-C cable, and run
  `pio device list`.
- Permission denied on `/dev/ttyACM0`: confirm `dialout` membership after a
  full logout/login.
- Port busy: close `pio device monitor`, Arduino Serial Monitor, `screen`, or
  another `pc-bridge` process.
- Claude page stale: make sure Claude Code has restarted after the statusLine
  hook was added.
