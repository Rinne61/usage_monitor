#include <Arduino.h>
#include "config.h"
#include "display/display_port.h"
#include "model/monitor_state.h"
#include "transport/usb_serial_transport.h"
#include "ui/ui.h"
#include "utils/json_parse.h"

static MonitorState current_state;
static UsbSerialTransport serial_transport;
static unsigned long last_ready_ms = 0;
static bool ui_ready = false;

static int target_brightness = DISPLAY_BRIGHTNESS;
static int current_brightness = DISPLAY_BRIGHTNESS;
static unsigned long last_fade_step_ms = 0;

// Diagnostic counters for stale-flap investigation. Reported only when
// handle_stale() flips, so we get a forensic snapshot for free without
// flooding the serial output. `loop_max_gap_ms` is the longest observed gap
// between consecutive loop() iterations; if this spikes near STALE_TIMEOUT_MS
// the blockage is firmware-side. If it stays small but state messages still
// stop arriving, the gap is on the PC side or the USB link.
static uint32_t state_rx_count = 0;
static unsigned long loop_prev_tick_ms = 0;
static unsigned long loop_max_gap_ms = 0;

static void apply_auto_brightness()
{
    int next_target = current_state.pc.screen_locked ? 0 : DISPLAY_BRIGHTNESS;
    if (next_target == target_brightness) {
        return;
    }
    target_brightness = next_target;
    Serial.printf("[DBG] brightness target -> %d%% (locked=%d, from %d%%)\n",
                  target_brightness,
                  current_state.pc.screen_locked ? 1 : 0,
                  current_brightness);
}

static void tick_brightness_fade()
{
    if (current_brightness == target_brightness) {
        return;
    }
    unsigned long now = millis();
    if (now - last_fade_step_ms < BRIGHTNESS_FADE_STEP_MS) {
        return;
    }
    last_fade_step_ms = now;

    int delta = target_brightness - current_brightness;
    int step = BRIGHTNESS_FADE_STEP_PCT;
    if (step > abs(delta)) {
        step = abs(delta);
    }
    current_brightness += (delta > 0) ? step : -step;
    display_port_set_brightness(current_brightness);

    if (current_brightness == target_brightness) {
        Serial.printf("[DBG] brightness fade complete -> %d%%\n", current_brightness);
    }
}

static void send_ready()
{
    String msg = "{\"type\":\"ready\",\"device\":\"";
    msg += DEVICE_NAME;
    msg += "\",\"fw\":\"";
    msg += FW_VERSION;
    msg += "\"}";
    serial_transport.send_json(msg);
}

static void send_error(const String &message)
{
    String escaped = message;
    escaped.replace("\\", "\\\\");
    escaped.replace("\"", "'");
    String msg = "{\"type\":\"error\",\"message\":\"";
    msg += escaped;
    msg += "\"}";
    serial_transport.send_json(msg);
}

static void send_ack(const String &ts)
{
    String msg = "{\"type\":\"ack\",\"ts\":\"";
    msg += ts;
    msg += "\"}";
    serial_transport.send_json(msg);
}

static void print_banner()
{
    Serial.printf("[DBG] Codex USB Monitor %s\n", FW_VERSION);
    Serial.printf("[DBG] USB CDC baud: %d\n", USB_CDC_BAUD);
    Serial.printf("[DBG] stale timeout: %dms\n", STALE_TIMEOUT_MS);
    Serial.println("[DBG] transport: USB CDC NDJSON only");
}

// Short LVGL-lock timeout: if the LVGL task is mid-frame on the RGB panel we
// must not block loop() waiting — that starves USB CDC reads, the RX buffer
// fills, PC-side drain back-pressures, and the resulting ≥10 s read gap
// trips STALE_TIMEOUT_MS on the firmware. Skipping a UI repaint is harmless:
// `last_received_ms` is already updated inside parse_monitor_json before we
// get here, and the next state message will repaint with fresher data anyway.
static const int UI_LOCK_WAIT_MS = 20;

static void update_ui_locked()
{
    if (!ui_ready) {
        return;
    }
    if (display_port_lock(UI_LOCK_WAIT_MS)) {
        ui_update(current_state);
        ui_set_stale(current_state.is_stale);
        ui_set_usb_connected(current_state.has_live_data && !current_state.is_stale);
        display_port_unlock();
    }
}

static void load_mock_ui()
{
    if (!MOCK_MODE) {
        return;
    }

    current_state = get_mock_state();
    update_ui_locked();
    Serial.println("[DBG] mock UI loaded");
}

static void handle_stale()
{
    if (!current_state.has_live_data || current_state.last_received_ms == 0) {
        return;
    }

    const unsigned long gap_ms = millis() - current_state.last_received_ms;
    const bool stale = gap_ms > STALE_TIMEOUT_MS;
    if (stale == current_state.is_stale) {
        return;
    }

    current_state.is_stale = stale;
    if (ui_ready && display_port_lock(UI_LOCK_WAIT_MS)) {
        ui_set_stale(stale);
        ui_set_usb_connected(!stale);
        display_port_unlock();
    }

    // Forensic snapshot at every flip: actual gap (was it really >10 s, or
    // borderline?), total states received so far, and the worst loop()
    // iteration gap since boot. Compare these against the PC bridge's
    // `sent #N` counter to pinpoint which side dropped the beat.
    Serial.printf("[DBG] state %s | gap=%lums rx_total=%lu loop_max_gap=%lums\n",
                  stale ? "stale" : "live",
                  gap_ms,
                  (unsigned long)state_rx_count,
                  loop_max_gap_ms);
}

static void handle_message(const String &line)
{
    ParsedMessage parsed;
    if (!parse_monitor_json(line, current_state, parsed)) {
        Serial.print("[DBG] ");
        Serial.println(parsed.error);
        send_error(parsed.error.length() > 0 ? parsed.error : "json parse failed");
        return;
    }

    if (parsed.type == JsonMessageType::Ping) {
        send_ack(parsed.ts);
        return;
    }

    if (parsed.type == JsonMessageType::Config) {
        if (parsed.has_brightness) {
            display_port_set_brightness(parsed.brightness);
        }
        send_ack(parsed.ts);
        return;
    }

    if (parsed.type == JsonMessageType::State) {
        state_rx_count++;
        update_ui_locked();
        apply_auto_brightness();
        send_ack(parsed.ts);
        Serial.printf(
            "[DBG] state: codex 5h=%d%% wk=%d%% claude 5h=%d%% 7d=%d%% cpu=%.1f ram=%.1f locked=%d\n",
            current_state.codex.primary_used_percent,
            current_state.codex.secondary_used_percent,
            current_state.claude.primary_used_percent,
            current_state.claude.secondary_used_percent,
            current_state.pc.cpu_percent,
            current_state.pc.ram_percent,
            current_state.pc.screen_locked ? 1 : 0
        );
    }
}

void setup()
{
    serial_transport.begin(USB_CDC_BAUD);
    print_banner();

    if (!display_port_init()) {
        Serial.println("[DBG] display init failed; serial transport remains active");
    } else if (display_port_lock(-1)) {
        ui_init();
        ui_ready = true;
        display_port_unlock();
        load_mock_ui();
    }

    send_ready();
    last_ready_ms = millis();
}

void loop()
{
    // Track the longest loop() iteration since boot. Any single iteration
    // taking close to STALE_TIMEOUT_MS means the firmware-side starved itself
    // (LVGL frame, blocking USB write, watchdog stretch, etc.). If this stays
    // low while stale still trips, the gap is on the PC bridge or USB link.
    const unsigned long loop_now = millis();
    if (loop_prev_tick_ms != 0) {
        const unsigned long gap = loop_now - loop_prev_tick_ms;
        if (gap > loop_max_gap_ms) {
            loop_max_gap_ms = gap;
        }
    }
    loop_prev_tick_ms = loop_now;

    // Drain every complete line that's already in the USB CDC RX buffer this
    // iteration. The old `if` consumed at most one line per loop, so any
    // 100-300 ms hiccup (LVGL frame on the RGB panel, etc.) would let the PC's
    // 1 Hz stream queue up faster than we could read it. RX buffer is 4 KB
    // (~4 state messages) — once it backs up, PC-side drain blocks and a
    // ≥10 s read gap appears, tripping STALE_TIMEOUT_MS on every cycle.
    String line;
    while (serial_transport.read_line(line)) {
        line.trim();
        if (line.length() > 0) {
            handle_message(line);
        }
    }

    handle_stale();
    tick_brightness_fade();

    if (!current_state.has_live_data && millis() - last_ready_ms > READY_INTERVAL_MS) {
        send_ready();
        last_ready_ms = millis();
    }

    delay(5);
}
