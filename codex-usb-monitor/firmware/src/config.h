#ifndef CONFIG_H
#define CONFIG_H

#define FW_VERSION "0.1.0"
#define DEVICE_NAME "esp32-s3-4.3b"

#define WIFI_ENABLED 0
#define MQTT_ENABLED 0
#define WEBSOCKET_ENABLED 0
#define HTTP_ENABLED 0

#define STALE_TIMEOUT_MS 10000
#define REFRESH_INTERVAL_MS 1000
#define READY_INTERVAL_MS 30000

#define MOCK_MODE 1

#define USB_CDC_BAUD 115200
// RX buffer sized to hold several queued state messages (~1 KB each) so a
// transient LVGL hiccup on the firmware doesn't immediately back-pressure the
// PC-side drain.
#define USB_SERIAL_RX_BUFFER_SIZE 8192
#define USB_SERIAL_TX_BUFFER_SIZE 1024
#define SERIAL_LINE_BUFFER_SIZE 8192
// ArduinoJson v6 DynamicJsonDocument size is the parse-tree heap budget, not
// the JSON byte length. Rule of thumb is 2-3× the JSON string. Leave headroom
// for variable-length fields like `active_window` (IDE/browser titles spike).
#define JSON_DOC_CAPACITY 8192
#define DISPLAY_BRIGHTNESS 80
#define BRIGHTNESS_FADE_STEP_MS 20
#define BRIGHTNESS_FADE_STEP_PCT 2

#endif
