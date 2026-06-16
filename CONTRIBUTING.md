# Contributing

Thanks for helping improve Codex USB Monitor.

## Development Setup

Use the platform-specific install guide for your host:

- Linux: `codex-usb-monitor/docs/install/linux.md`
- macOS: `codex-usb-monitor/docs/install/macos.md`

For bridge-only work:

```bash
cd codex-usb-monitor/pc-bridge
npm install
npm test
```

For firmware work:

```bash
cd codex-usb-monitor/firmware
pio run
```

## Before Opening A PR

- Do not commit `.env`, Claude/Codex auth files, PlatformIO build output, or
  `node_modules`.
- Keep credentials on the host PC; never add tokens to firmware.
- Run `git diff --check`.
- Run the relevant bridge syntax checks or firmware build for the files you
  changed.
- Update README/docs when setup, config, protocol, or user-visible behavior
  changes.

## Pull Request Style

- Keep changes focused.
- Explain the platform tested, for example Linux bridge, macOS bridge, or
  Waveshare firmware.
- Include screenshots or serial logs only after removing local paths, account
  IDs, tokens, and private window titles.
