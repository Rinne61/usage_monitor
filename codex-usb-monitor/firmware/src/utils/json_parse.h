#ifndef JSON_PARSE_H
#define JSON_PARSE_H

#include <Arduino.h>
#include "model/monitor_state.h"

enum class JsonMessageType {
    Unknown,
    State,
    Ping,
    Config,
};

struct ParsedMessage {
    JsonMessageType type = JsonMessageType::Unknown;
    String ts;
    bool has_brightness = false;
    uint8_t brightness = 0;
    String theme;
    String error;
};

bool parse_monitor_json(const String &json, MonitorState &state, ParsedMessage &message);

#endif
