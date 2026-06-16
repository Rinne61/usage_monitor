#ifndef UI_H
#define UI_H

#include <lvgl.h>
#include "model/monitor_state.h"

void ui_init();
void ui_update(const MonitorState &state);
void ui_set_stale(bool stale);
void ui_set_usb_connected(bool connected);

#endif