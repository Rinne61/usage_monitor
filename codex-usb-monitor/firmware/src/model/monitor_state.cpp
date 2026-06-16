#include "monitor_state.h"

MonitorState get_mock_state() {
    MonitorState state;
    state.from_mock = true;
    state.is_stale = false;
    state.has_live_data = false;
    state.last_update_ts = "2026-05-12 14:30:00";
    state.last_received_ms = 0;

    state.codex.primary_used_percent = 65;
    state.codex.primary_remaining_percent = 35;
    state.codex.primary_reset_time = "18:30";
    state.codex.secondary_used_percent = 72;
    state.codex.secondary_remaining_percent = 28;
    state.codex.secondary_reset_time = "15/05 - 00:00";
    state.codex.credits_balance = 142;
    state.codex.plan = "pro";
    state.codex.rate_limit_reached_type = "OK";
    state.codex.availability = "mock";
    state.codex.last_update_time = state.last_update_ts;

    state.claude.primary_used_percent = 22;
    state.claude.primary_remaining_percent = 78;
    state.claude.primary_reset_time = "20:14";
    state.claude.secondary_used_percent = 47;
    state.claude.secondary_remaining_percent = 53;
    state.claude.secondary_reset_time = "20/05 - 09:01";
    state.claude.ctx_used_percent = 38;
    state.claude.cache_hit_percent = 74;
    state.claude.current_model = "Sonnet 4.6";
    state.claude.plan = "pro";
    state.claude.rate_limit_reached_type = "OK";
    state.claude.availability = "mock";
    state.claude.last_update_time = state.last_update_ts;

    state.pc.cpu_percent = 34.7f;
    state.pc.ram_percent = 62.1f;
    state.pc.active_window = "Visual Studio Code";
    state.pc.disk_percent = 42.0f;
    state.pc.network_online = true;
    state.pc.uptime_seconds = 3600;
    state.pc.screen_locked = false;

    return state;
}
