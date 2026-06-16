#include "json_parse.h"
#include "config.h"
#include <ArduinoJson.h>

static int clamp_percent(int value, int fallback)
{
    if (value < 0) {
        return fallback;
    }
    if (value > 100) {
        return 100;
    }
    return value;
}

static void parse_codex(JsonObject codex, CodexState &state)
{
    if (codex.isNull()) {
        return;
    }

    state.primary_used_percent = clamp_percent(codex["primary_used_percent"] | state.primary_used_percent, 0);
    state.primary_remaining_percent = clamp_percent(
        codex["primary_remaining_percent"] | (100 - state.primary_used_percent),
        100 - state.primary_used_percent
    );
    state.primary_reset_time = codex["primary_reset_time"] | state.primary_reset_time.c_str();
    state.secondary_used_percent = clamp_percent(codex["secondary_used_percent"] | state.secondary_used_percent, 0);
    state.secondary_remaining_percent = clamp_percent(
        codex["secondary_remaining_percent"] | (100 - state.secondary_used_percent),
        100 - state.secondary_used_percent
    );
    state.secondary_reset_time = codex["secondary_reset_time"] | state.secondary_reset_time.c_str();
    state.credits_balance = codex["credits_balance"] | state.credits_balance;
    state.plan = codex["plan"] | state.plan.c_str();
    state.rate_limit_reached_type = codex["rate_limit_reached_type"] | state.rate_limit_reached_type.c_str();
    state.availability = codex["availability"] | state.availability.c_str();
    state.last_update_time = codex["last_update_time"] | state.last_update_time.c_str();
}

static void parse_claude(JsonObject claude, ClaudeState &state)
{
    if (claude.isNull()) {
        return;
    }

    state.primary_used_percent = clamp_percent(claude["primary_used_percent"] | state.primary_used_percent, 0);
    state.primary_remaining_percent = clamp_percent(
        claude["primary_remaining_percent"] | (100 - state.primary_used_percent),
        100 - state.primary_used_percent
    );
    state.primary_reset_time = claude["primary_reset_time"] | state.primary_reset_time.c_str();
    state.secondary_used_percent = clamp_percent(claude["secondary_used_percent"] | state.secondary_used_percent, 0);
    state.secondary_remaining_percent = clamp_percent(
        claude["secondary_remaining_percent"] | (100 - state.secondary_used_percent),
        100 - state.secondary_used_percent
    );
    state.secondary_reset_time = claude["secondary_reset_time"] | state.secondary_reset_time.c_str();
    state.ctx_used_percent = clamp_percent(claude["ctx_used_percent"] | state.ctx_used_percent, 0);
    state.cache_hit_percent = clamp_percent(claude["cache_hit_percent"] | state.cache_hit_percent, 0);
    state.current_model = claude["current_model"] | state.current_model.c_str();
    state.plan = claude["plan"] | state.plan.c_str();
    state.rate_limit_reached_type = claude["rate_limit_reached_type"] | state.rate_limit_reached_type.c_str();
    state.availability = claude["availability"] | state.availability.c_str();
    state.last_update_time = claude["last_update_time"] | state.last_update_time.c_str();
}

static void parse_pc(JsonObject pc, PcState &state)
{
    if (pc.isNull()) {
        return;
    }

    state.cpu_percent = pc["cpu_percent"] | state.cpu_percent;
    state.ram_percent = pc["ram_percent"] | state.ram_percent;
    state.active_window = pc["active_window"] | state.active_window.c_str();
    state.disk_percent = pc["disk_percent"] | state.disk_percent;
    state.network_online = pc["network_online"] | state.network_online;
    state.uptime_seconds = pc["uptime_seconds"] | state.uptime_seconds;
    state.screen_locked = pc["screen_locked"] | state.screen_locked;
}

bool parse_monitor_json(const String &json, MonitorState &state, ParsedMessage &message)
{
    message = ParsedMessage{};

    if (json == "__LINE_OVERFLOW__") {
        message.error = "serial line too long";
        return false;
    }

    DynamicJsonDocument doc(JSON_DOC_CAPACITY);
    DeserializationError error = deserializeJson(doc, json);

    if (error) {
        message.error = String("json parse failed: ") + error.c_str();
        return false;
    }

    const char *msg_type = doc["type"] | "";
    message.ts = doc["ts"] | "";

    if (strcmp(msg_type, "ping") == 0) {
        message.type = JsonMessageType::Ping;
        return true;
    }

    if (strcmp(msg_type, "config") == 0) {
        message.type = JsonMessageType::Config;
        if (doc["brightness"].is<int>()) {
            int brightness = doc["brightness"] | 0;
            if (brightness < 0) brightness = 0;
            if (brightness > 100) brightness = 100;
            message.has_brightness = true;
            message.brightness = static_cast<uint8_t>(brightness);
        }
        message.theme = doc["theme"] | "";
        return true;
    }

    if (strcmp(msg_type, "state") != 0) {
        message.error = String("unknown message type: ") + msg_type;
        return false;
    }

    message.type = JsonMessageType::State;
    state.last_update_ts = message.ts;
    state.last_received_ms = millis();
    state.is_stale = false;
    state.has_live_data = true;
    state.from_mock = false;

    parse_codex(doc["codex"].as<JsonObject>(), state.codex);
    parse_claude(doc["claude"].as<JsonObject>(), state.claude);
    parse_pc(doc["pc"].as<JsonObject>(), state.pc);

    return true;
}
