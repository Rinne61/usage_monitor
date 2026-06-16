# Waveshare 4.3B Setup

Target hardware: Waveshare ESP32-S3-Touch-LCD-4.3B, also sold as 4.3S3-B in some listings. The official documentation identifies the module class as ESP32-S3-WROOM-1-N16R8: 16MB flash and 8MB PSRAM, with an 800x480 RGB LCD.

Official docs:

- https://docs.waveshare.net/ESP32-S3-Touch-LCD-4.3B
- https://docs.waveshare.net/ESP32-S3-Touch-LCD-4.3B/Development-Environment-Setup-Arduino

## USB-C Role

The same USB-C cable is used for:

- flashing firmware with PlatformIO
- runtime USB CDC serial data between PC bridge and ESP32

It is not an HDMI cable path and it does not make the board a generic USB monitor.

Use a data-capable USB-C cable. Charge-only cables are a common cause of missing COM ports.

## PlatformIO

Install either the VS Code PlatformIO extension or the CLI:

```bash
pip install platformio
pio --version
```

## Firmware Build

```bash
cd codex-usb-monitor/firmware
pio run
```

The project uses:

- Arduino framework
- Arduino-ESP32 3.1.1 through the installed PlatformIO `espressif32` platform
- LVGL v8.4
- ArduinoJson v6
- ESP32_Display_Panel board support for `BOARD_WAVESHARE_ESP32_S3_TOUCH_LCD_4_3_B`
- custom PlatformIO board metadata in `firmware/boards/waveshare_esp32_s3_touch_lcd_4_3b.json`

Important settings are in `platformio.ini`:

```ini
board = waveshare_esp32_s3_touch_lcd_4_3b
board_build.psram_type = opi
board_build.arduino.memory_type = qio_opi
build_flags =
    -DBOARD_HAS_PSRAM
    -DARDUINO_USB_MODE=1
    -DARDUINO_USB_CDC_ON_BOOT=1
    -DESP_PANEL_BOARD_DEFAULT_USE_SUPPORTED=1
    -DBOARD_WAVESHARE_ESP32_S3_TOUCH_LCD_4_3_B
```

## Upload

```bash
cd codex-usb-monitor/firmware
pio run -t upload
```

If upload fails:

1. hold `BOOT`
2. press and release `RESET`
3. release `BOOT`
4. run `pio run -t upload` again

## Serial Logs

```bash
cd codex-usb-monitor/firmware
pio device monitor
```

Expected startup includes JSON `ready` plus debug lines:

```text
[DBG] Codex USB Monitor 0.1.0
[DBG] transport: USB CDC NDJSON only
{"type":"ready","device":"esp32-s3-4.3b","fw":"0.1.0"}
```

The firmware also shows mock UI data immediately after boot.

## Troubleshooting

### No COM Port

- verify the cable supports data
- try another USB port
- use `pio device list`
- on Linux, add your user to `dialout`

### Upload Fails

- use the BOOT/RESET sequence above
- close `pio device monitor`, Arduino Serial Monitor, PuTTY, or any program using the port
- reduce upload speed if needed

### Black Screen

- confirm `pio run` is using `Waveshare ESP32-S3-Touch-LCD-4.3B`
- confirm PSRAM flags are present
- reset the board after upload
- if using a different Waveshare 4.3 variant, verify it is the 4.3B/N16R8 model

### LVGL Or Display Build Errors

- make sure PlatformIO is using Arduino-ESP32 3.x, not Arduino-ESP32 2.x
- run `pio run -t clean && pio run`
- keep LVGL at v8.x for this firmware

### JSON Parse Errors

- send exactly one JSON object per line
- terminate each object with `\n`
- keep each line under 4096 bytes
- do not paste partial JSON fragments into the monitor

### Screen Shows Mock But Does Not Update

- start `pc-bridge`
- check the active platform `.env` `SERIAL_PORT`
- make sure no serial monitor is holding the same port
- watch PC logs for `Serial port connected` and `sent #...`
