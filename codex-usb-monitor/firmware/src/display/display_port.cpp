#include "display_port.h"
#include "lvgl_v8_port.h"

#include <Arduino.h>
#include <esp_display_panel.hpp>

using esp_panel::board::Board;

static Board *board = nullptr;
static uint8_t current_brightness = 80;

bool display_port_init()
{
    if (board != nullptr) {
        return true;
    }

    Serial.println("[DISP] Initializing Waveshare 4.3B panel");

    board = new Board();
    if (board == nullptr) {
        Serial.println("[DISP] FATAL: Cannot create panel board");
        return false;
    }

    if (!board->init()) {
        Serial.println("[DISP] FATAL: panel board init() failed");
        delete board;
        board = nullptr;
        return false;
    }

    if (!board->begin()) {
        Serial.println("[DISP] FATAL: panel board begin() failed");
        delete board;
        board = nullptr;
        return false;
    }

    if (!lvgl_port_init(board->getLCD(), board->getTouch())) {
        Serial.println("[DISP] FATAL: LVGL port init failed");
        delete board;
        board = nullptr;
        return false;
    }

    display_port_set_brightness(current_brightness);
    Serial.println("[DISP] Display initialization complete");
    return true;
}

bool display_port_lock(int timeout_ms)
{
    return lvgl_port_lock(timeout_ms);
}

bool display_port_unlock()
{
    return lvgl_port_unlock();
}

void display_port_set_brightness(uint8_t pct)
{
    if (pct > 100) {
        pct = 100;
    }
    current_brightness = pct;

    if (board == nullptr || board->getBacklight() == nullptr) {
        return;
    }

    board->getBacklight()->setBrightness(pct);
}

lv_disp_t *display_port_get_disp()
{
    return lv_disp_get_default();
}
