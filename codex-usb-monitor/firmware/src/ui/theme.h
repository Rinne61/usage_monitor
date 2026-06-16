#ifndef THEME_H
#define THEME_H

#include <lvgl.h>
#include <string.h>

#define SCREEN_WIDTH 800
#define SCREEN_HEIGHT 480

#define TAB_BAR_HEIGHT 44
#define BOTTOM_BAR_HEIGHT 86
#define CONTENT_TOP_MARGIN 0
#define CONTENT_PANEL_HEIGHT 350

#define TAB_BTN_WIDTH 110
#define TAB_BTN_HEIGHT 32
#define TAB_INDICATOR_HEIGHT 3

#define SIDE_PANEL_WIDTH 380
#define SIDE_PANEL_HEIGHT 232
#define PAGE_STRIP_HEIGHT 90

#define PROGRESS_BAR_WIDTH 328
#define PROGRESS_BAR_HEIGHT 22
#define MINI_BAR_WIDTH 160
#define MINI_BAR_HEIGHT 8

#define COLOR_BG lv_color_hex(0x101214)
#define COLOR_SURFACE lv_color_hex(0x191D21)
#define COLOR_SURFACE_2 lv_color_hex(0x20262B)
#define COLOR_BAR_BG lv_color_hex(0x2A3036)
#define COLOR_TEXT lv_color_hex(0xF3F6F8)
#define COLOR_TEXT_SECONDARY lv_color_hex(0xAAB3BA)
#define COLOR_NORMAL lv_color_hex(0x32D583)
#define COLOR_WARNING lv_color_hex(0xF5A524)
#define COLOR_DANGER lv_color_hex(0xF04438)
#define COLOR_INFO lv_color_hex(0x38BDF8)
#define COLOR_MUTED lv_color_hex(0x667085)

#define COLOR_CODEX lv_color_hex(0x32D583)
#define COLOR_CLAUDE lv_color_hex(0xD97757)
#define COLOR_CACHE lv_color_hex(0x38BDF8)

#define FONT_TITLE (&lv_font_montserrat_20)
#define FONT_HUGE (&lv_font_montserrat_48)
#define FONT_MEDIUM (&lv_font_montserrat_18)
#define FONT_SMALL (&lv_font_montserrat_14)
#define FONT_TINY (&lv_font_montserrat_12)

inline lv_color_t get_progress_color(int percent)
{
    if (percent >= 90) {
        return COLOR_DANGER;
    }
    if (percent >= 70) {
        return COLOR_WARNING;
    }
    return COLOR_NORMAL;
}

inline lv_color_t get_plan_color(const char *plan)
{
    if (strcmp(plan, "plus") == 0) {
        return COLOR_INFO;
    }
    if (strcmp(plan, "pro") == 0 || strcmp(plan, "team") == 0) {
        return lv_color_hex(0xA855F7);
    }
    return COLOR_MUTED;
}

#endif
