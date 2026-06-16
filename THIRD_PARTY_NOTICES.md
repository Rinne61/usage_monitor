# Third Party Notices

This repository is licensed under the MIT License. Third party dependencies are
distributed under their own licenses.

## PC Bridge

Node.js dependencies are declared in:

- `codex-usb-monitor/pc-bridge/package.json`
- `codex-usb-monitor/pc-bridge/package-lock.json`

Install them with `npm install` and review their package metadata for exact
license terms.

## Firmware

Firmware dependencies are declared in:

- `codex-usb-monitor/firmware/platformio.ini`

PlatformIO downloads these libraries during build. The local checkout under
`firmware/ESP32_Display_Panel/`, when present, is ignored and should not be
committed as part of this repository.
