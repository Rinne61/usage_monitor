#ifndef DISPLAY_PORT_H
#define DISPLAY_PORT_H

#include <lvgl.h>

bool display_port_init();
bool display_port_lock(int timeout_ms);
bool display_port_unlock();
void display_port_set_brightness(uint8_t pct);
lv_disp_t *display_port_get_disp();
#endif
