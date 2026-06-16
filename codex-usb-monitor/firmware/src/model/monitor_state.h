#ifndef MONITOR_STATE_H
#define MONITOR_STATE_H

#include <Arduino.h>

struct CodexState {
    int primary_used_percent;
    int primary_remaining_percent;
    String primary_reset_time;
    int secondary_used_percent;
    int secondary_remaining_percent;
    String secondary_reset_time;
    int credits_balance;
    String plan;
    String rate_limit_reached_type;
    String availability;
    String last_update_time;
};

struct ClaudeState {
    int primary_used_percent;
    int primary_remaining_percent;
    String primary_reset_time;
    int secondary_used_percent;
    int secondary_remaining_percent;
    String secondary_reset_time;
    int ctx_used_percent;
    int cache_hit_percent;
    String current_model;
    String plan;
    String rate_limit_reached_type;
    String availability;
    String last_update_time;
};

struct PcState {
    float cpu_percent;
    float ram_percent;
    String active_window;
    float disk_percent;
    bool network_online;
    unsigned long uptime_seconds;
    bool screen_locked;
};

struct MonitorState {
    String last_update_ts;
    CodexState codex;
    ClaudeState claude;
    PcState pc;
    bool is_stale;
    bool has_live_data;
    bool from_mock;
    unsigned long last_received_ms;

    MonitorState()
        : is_stale(true)
        , has_live_data(false)
        , from_mock(false)
        , last_received_ms(0)
    {
        codex.primary_used_percent = 0;
        codex.primary_remaining_percent = 100;
        codex.secondary_used_percent = 0;
        codex.secondary_remaining_percent = 100;
        codex.credits_balance = 0;
        codex.plan = "free";
        codex.rate_limit_reached_type = "OK";
        codex.availability = "unknown";
        codex.last_update_time = "";
        claude.primary_used_percent = 0;
        claude.primary_remaining_percent = 100;
        claude.primary_reset_time = "--:--";
        claude.secondary_used_percent = 0;
        claude.secondary_remaining_percent = 100;
        claude.secondary_reset_time = "--/-- - --:--";
        claude.ctx_used_percent = 0;
        claude.cache_hit_percent = 0;
        claude.current_model = "?";
        claude.plan = "pro";
        claude.rate_limit_reached_type = "OK";
        claude.availability = "unknown";
        claude.last_update_time = "";
        pc.cpu_percent = 0.0f;
        pc.ram_percent = 0.0f;
        pc.active_window = "";
        pc.disk_percent = 0.0f;
        pc.network_online = false;
        pc.uptime_seconds = 0;
        pc.screen_locked = false;
    }
};

MonitorState get_mock_state();

#endif
