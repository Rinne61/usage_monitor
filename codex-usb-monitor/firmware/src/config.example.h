#ifndef CONFIG_H
#define CONFIG_H

#define FW_VERSION "0.1.0"
#define DEVICE_NAME "esp32-s3-4.3b"

/*
 * Wi-Fi Configuration
 *
 * Set to 1 to enable Wi-Fi functionality (for OTA updates or network features).
 * Currently not used — all communication is via USB CDC.
 * Default: 0 (disabled)
 */
#define WIFI_ENABLED 0
#define MQTT_ENABLED 0
#define WEBSOCKET_ENABLED 0
#define HTTP_ENABLED 0

/*
 * Stale Detection Timeout (ms)
 *
 * If no data is received from the PC bridge within this time window,
 * the display will show a "STALE" overlay and status indicator.
 *
 * Default: 10000 (10 seconds)
 */
#define STALE_TIMEOUT_MS 10000

/*
 * Refresh Interval (ms)
 *
 * Minimum time between display updates. The UI will not update more
 * frequently than this, even if messages arrive faster.
 *
 * Default: 1000 (1 second)
 */
#define REFRESH_INTERVAL_MS 1000

/*
 * Mock Mode
 *
 * When enabled (1), the firmware loads mock data on startup and displays
 * sample Codex usage and PC stats. This is useful for:
 *   - Testing the display without the PC bridge running
 *   - Hardware verification
 *   - Development and debugging
 *
 * Set to 0 to disable mock data and only display real data from the PC bridge.
 * Default: 1 (enabled)
 */
#define MOCK_MODE 1

/*
 * USB CDC Baud Rate
 *
 * Communication speed for USB serial data exchange with the PC bridge.
 * Both the firmware and PC bridge must use the same baud rate.
 *
 * Supported values: 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600
 * Default: 115200
 */
#define USB_CDC_BAUD 115200
#define USB_SERIAL_RX_BUFFER_SIZE 4096
#define USB_SERIAL_TX_BUFFER_SIZE 1024
#define READY_INTERVAL_MS 30000
#define SERIAL_LINE_BUFFER_SIZE 4096
#define JSON_DOC_CAPACITY 4096

/*
 * Display Brightness (%)
 *
 * Initial brightness level for the LCD backlight.
 * Range: 0-100
 * Default: 80
 */
#define DISPLAY_BRIGHTNESS 80

#endif
