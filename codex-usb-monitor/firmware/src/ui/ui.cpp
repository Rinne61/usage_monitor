#include "ui.h"
#include "theme.h"
#include <cstdio>

enum PageIndex {
    PAGE_CODEX = 0,
    PAGE_CLAUDE = 1,
    PAGE_COUNT
};

static lv_obj_t *label_usb = nullptr;
static lv_obj_t *label_timestamp = nullptr;
static lv_obj_t *label_stale = nullptr;

static lv_obj_t *tab_btn[PAGE_COUNT] = {nullptr, nullptr};
static lv_obj_t *tab_indicator[PAGE_COUNT] = {nullptr, nullptr};
static lv_obj_t *tile_widgets[PAGE_COUNT] = {nullptr, nullptr};
static lv_obj_t *tileview = nullptr;
static int active_page = PAGE_CODEX;

// Codex page widgets
static lv_obj_t *codex_label_5h_pct = nullptr;
static lv_obj_t *codex_bar_5h = nullptr;
static lv_obj_t *codex_label_5h_remaining = nullptr;
static lv_obj_t *codex_label_5h_reset = nullptr;
static lv_obj_t *codex_label_weekly_pct = nullptr;
static lv_obj_t *codex_bar_weekly = nullptr;
static lv_obj_t *codex_label_weekly_remaining = nullptr;
static lv_obj_t *codex_label_weekly_reset = nullptr;
static lv_obj_t *codex_label_plan_badge = nullptr;
static lv_obj_t *codex_label_limit = nullptr;
static lv_obj_t *codex_label_credits = nullptr;
static lv_obj_t *codex_label_availability = nullptr;

// Claude page widgets
static lv_obj_t *claude_label_5h_pct = nullptr;
static lv_obj_t *claude_bar_5h = nullptr;
static lv_obj_t *claude_label_5h_remaining = nullptr;
static lv_obj_t *claude_label_5h_reset = nullptr;
static lv_obj_t *claude_label_weekly_pct = nullptr;
static lv_obj_t *claude_bar_weekly = nullptr;
static lv_obj_t *claude_label_weekly_remaining = nullptr;
static lv_obj_t *claude_label_weekly_reset = nullptr;
static lv_obj_t *claude_label_model_badge = nullptr;
static lv_obj_t *claude_bar_ctx = nullptr;
static lv_obj_t *claude_label_ctx = nullptr;
static lv_obj_t *claude_label_cache = nullptr;
static lv_obj_t *claude_label_limit = nullptr;
static lv_obj_t *claude_label_availability = nullptr;

// Bottom bar (PC stats — global)
static lv_obj_t *label_cpu = nullptr;
static lv_obj_t *label_ram = nullptr;

static lv_obj_t *stale_overlay = nullptr;

static lv_style_t style_bg;
static lv_style_t style_band;
static lv_style_t style_panel;
static lv_style_t style_bar_bg;
static lv_style_t style_bar_indicator;
static lv_style_t style_badge;
static lv_style_t style_overlay;
static lv_style_t style_tab_btn;
static lv_style_t style_row_transparent;

static void disable_scroll(lv_obj_t *obj)
{
    lv_obj_clear_flag(obj, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_scrollbar_mode(obj, LV_SCROLLBAR_MODE_OFF);
}

static lv_obj_t *make_label(lv_obj_t *parent, const char *text, const lv_font_t *font, lv_color_t color)
{
    lv_obj_t *label = lv_label_create(parent);
    lv_obj_set_style_text_font(label, font, 0);
    lv_obj_set_style_text_color(label, color, 0);
    lv_obj_set_style_text_letter_space(label, 0, 0);
    lv_label_set_text(label, text);
    return label;
}

static lv_obj_t *make_transparent_row(lv_obj_t *parent, lv_coord_t width, lv_coord_t height,
                                      lv_flex_align_t main, lv_coord_t pad_col)
{
    lv_obj_t *row = lv_obj_create(parent);
    lv_obj_add_style(row, &style_row_transparent, 0);
    lv_obj_set_size(row, width, height);
    lv_obj_set_flex_flow(row, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(row, main, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_column(row, pad_col, 0);
    disable_scroll(row);
    return row;
}

static lv_obj_t *make_band(lv_obj_t *parent, lv_coord_t width, lv_coord_t height)
{
    lv_obj_t *band = lv_obj_create(parent);
    lv_obj_add_style(band, &style_band, 0);
    lv_obj_set_size(band, width, height);
    disable_scroll(band);
    return band;
}

static lv_obj_t *make_usage_panel(lv_obj_t *parent, const char *title, lv_obj_t **pct, lv_obj_t **bar,
                                  lv_obj_t **remaining, lv_obj_t **reset)
{
    lv_obj_t *panel = lv_obj_create(parent);
    lv_obj_add_style(panel, &style_panel, 0);
    lv_obj_set_size(panel, SIDE_PANEL_WIDTH, SIDE_PANEL_HEIGHT);
    lv_obj_set_flex_flow(panel, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(panel, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_row(panel, 6, 0);
    disable_scroll(panel);

    make_label(panel, title, FONT_MEDIUM, COLOR_TEXT);

    *pct = make_label(panel, "--%", FONT_HUGE, COLOR_TEXT);

    *bar = lv_bar_create(panel);
    lv_obj_set_size(*bar, PROGRESS_BAR_WIDTH, PROGRESS_BAR_HEIGHT);
    lv_obj_add_style(*bar, &style_bar_bg, LV_PART_MAIN);
    lv_obj_add_style(*bar, &style_bar_indicator, LV_PART_INDICATOR);
    lv_bar_set_range(*bar, 0, 100);
    lv_bar_set_value(*bar, 0, LV_ANIM_OFF);

    *remaining = make_label(panel, "Remaining --%", FONT_SMALL, COLOR_TEXT_SECONDARY);
    *reset = make_label(panel, "Reset --", FONT_SMALL, COLOR_TEXT_SECONDARY);

    return panel;
}

static void create_styles()
{
    lv_style_init(&style_bg);
    lv_style_set_bg_color(&style_bg, COLOR_BG);
    lv_style_set_bg_opa(&style_bg, LV_OPA_COVER);

    lv_style_init(&style_band);
    lv_style_set_bg_color(&style_band, COLOR_SURFACE);
    lv_style_set_bg_opa(&style_band, LV_OPA_COVER);
    lv_style_set_border_width(&style_band, 0);
    lv_style_set_radius(&style_band, 0);
    lv_style_set_pad_all(&style_band, 10);

    lv_style_init(&style_panel);
    lv_style_set_bg_color(&style_panel, COLOR_SURFACE_2);
    lv_style_set_bg_opa(&style_panel, LV_OPA_COVER);
    lv_style_set_border_color(&style_panel, lv_color_hex(0x30363D));
    lv_style_set_border_width(&style_panel, 1);
    lv_style_set_radius(&style_panel, 8);
    lv_style_set_pad_all(&style_panel, 12);

    lv_style_init(&style_bar_bg);
    lv_style_set_bg_color(&style_bar_bg, COLOR_BAR_BG);
    lv_style_set_bg_opa(&style_bar_bg, LV_OPA_COVER);
    lv_style_set_border_width(&style_bar_bg, 0);
    lv_style_set_radius(&style_bar_bg, 4);

    lv_style_init(&style_bar_indicator);
    lv_style_set_bg_opa(&style_bar_indicator, LV_OPA_COVER);
    lv_style_set_radius(&style_bar_indicator, 4);

    lv_style_init(&style_badge);
    lv_style_set_text_color(&style_badge, lv_color_white());
    lv_style_set_text_font(&style_badge, FONT_TINY);
    lv_style_set_bg_opa(&style_badge, LV_OPA_COVER);
    lv_style_set_radius(&style_badge, 4);
    lv_style_set_pad_top(&style_badge, 4);
    lv_style_set_pad_bottom(&style_badge, 4);
    lv_style_set_pad_left(&style_badge, 10);
    lv_style_set_pad_right(&style_badge, 10);

    lv_style_init(&style_overlay);
    lv_style_set_bg_color(&style_overlay, lv_color_black());
    lv_style_set_bg_opa(&style_overlay, LV_OPA_70);
    lv_style_set_border_width(&style_overlay, 0);

    lv_style_init(&style_tab_btn);
    lv_style_set_bg_opa(&style_tab_btn, LV_OPA_TRANSP);
    lv_style_set_border_width(&style_tab_btn, 0);
    lv_style_set_radius(&style_tab_btn, 0);
    lv_style_set_pad_top(&style_tab_btn, 4);
    lv_style_set_pad_bottom(&style_tab_btn, 4);
    lv_style_set_pad_left(&style_tab_btn, 0);
    lv_style_set_pad_right(&style_tab_btn, 0);
    lv_style_set_text_color(&style_tab_btn, COLOR_TEXT_SECONDARY);
    lv_style_set_text_font(&style_tab_btn, FONT_MEDIUM);

    lv_style_init(&style_row_transparent);
    lv_style_set_bg_opa(&style_row_transparent, LV_OPA_TRANSP);
    lv_style_set_border_width(&style_row_transparent, 0);
    lv_style_set_pad_all(&style_row_transparent, 0);
}

static void set_active_tab(int index, lv_anim_enable_t anim);

static void on_tab_btn_clicked(lv_event_t *e)
{
    int target = (int)(intptr_t)lv_event_get_user_data(e);
    set_active_tab(target, LV_ANIM_ON);
}

static void apply_active_tab_styles(int index)
{
    if (index < 0 || index >= PAGE_COUNT) {
        return;
    }
    active_page = index;
    for (int i = 0; i < PAGE_COUNT; ++i) {
        lv_color_t color = (i == active_page) ? COLOR_TEXT : COLOR_TEXT_SECONDARY;
        lv_obj_set_style_text_color(tab_btn[i], color, 0);
        if (i == active_page) {
            lv_obj_clear_flag(tab_indicator[i], LV_OBJ_FLAG_HIDDEN);
        } else {
            lv_obj_add_flag(tab_indicator[i], LV_OBJ_FLAG_HIDDEN);
        }
    }
}

static void on_tileview_changed(lv_event_t *e)
{
    lv_obj_t *tv = lv_event_get_target(e);
    lv_obj_t *current = lv_tileview_get_tile_act(tv);
    if (current == nullptr) {
        return;
    }
    for (int i = 0; i < PAGE_COUNT; ++i) {
        if (tile_widgets[i] == current && i != active_page) {
            apply_active_tab_styles(i);
            return;
        }
    }
}

static void set_active_tab(int index, lv_anim_enable_t anim)
{
    if (index < 0 || index >= PAGE_COUNT) {
        return;
    }
    lv_obj_set_tile_id(tileview, index, 0, anim);
}

static lv_obj_t *make_tab_button(lv_obj_t *parent, const char *text, int index, lv_color_t accent)
{
    lv_obj_t *wrap = lv_obj_create(parent);
    lv_obj_add_style(wrap, &style_row_transparent, 0);
    lv_obj_set_size(wrap, TAB_BTN_WIDTH, TAB_BAR_HEIGHT);
    lv_obj_set_flex_flow(wrap, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(wrap, LV_FLEX_ALIGN_END, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_row(wrap, 2, 0);
    disable_scroll(wrap);

    lv_obj_t *btn = lv_obj_create(wrap);
    lv_obj_add_style(btn, &style_tab_btn, 0);
    lv_obj_set_size(btn, TAB_BTN_WIDTH, TAB_BTN_HEIGHT);
    lv_obj_set_flex_flow(btn, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(btn, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_add_flag(btn, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(btn, on_tab_btn_clicked, LV_EVENT_CLICKED, (void *)(intptr_t)index);
    disable_scroll(btn);
    make_label(btn, text, FONT_MEDIUM, COLOR_TEXT_SECONDARY);
    tab_btn[index] = btn;

    lv_obj_t *indicator = lv_obj_create(wrap);
    lv_obj_set_size(indicator, TAB_BTN_WIDTH - 24, TAB_INDICATOR_HEIGHT);
    lv_obj_set_style_bg_color(indicator, accent, 0);
    lv_obj_set_style_bg_opa(indicator, LV_OPA_COVER, 0);
    lv_obj_set_style_border_width(indicator, 0, 0);
    lv_obj_set_style_radius(indicator, 2, 0);
    lv_obj_set_style_pad_all(indicator, 0, 0);
    disable_scroll(indicator);
    tab_indicator[index] = indicator;
    if (index != PAGE_CODEX) {
        lv_obj_add_flag(indicator, LV_OBJ_FLAG_HIDDEN);
    }

    return wrap;
}

static void build_top_bar(lv_obj_t *screen)
{
    lv_obj_t *top = make_band(screen, SCREEN_WIDTH, TAB_BAR_HEIGHT);
    lv_obj_align(top, LV_ALIGN_TOP_MID, 0, 0);
    lv_obj_set_flex_flow(top, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(top, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_all(top, 0, 0);
    lv_obj_set_style_pad_left(top, 12, 0);
    lv_obj_set_style_pad_right(top, 14, 0);
    lv_obj_set_style_pad_column(top, 4, 0);

    make_tab_button(top, "Codex", PAGE_CODEX, COLOR_CODEX);
    make_tab_button(top, "Claude", PAGE_CLAUDE, COLOR_CLAUDE);

    lv_obj_t *spacer = lv_obj_create(top);
    lv_obj_add_style(spacer, &style_row_transparent, 0);
    lv_obj_set_size(spacer, 1, 1);
    lv_obj_set_flex_grow(spacer, 1);
    disable_scroll(spacer);

    lv_obj_t *status = make_transparent_row(top, 380, TAB_BAR_HEIGHT, LV_FLEX_ALIGN_END, 16);

    label_usb = make_label(status, "USB --", FONT_SMALL, COLOR_TEXT_SECONDARY);
    label_timestamp = make_label(status, "--", FONT_SMALL, COLOR_TEXT_SECONDARY);
    lv_obj_set_width(label_timestamp, 220);
    lv_label_set_long_mode(label_timestamp, LV_LABEL_LONG_DOT);
    label_stale = make_label(status, "", FONT_SMALL, COLOR_DANGER);
}

static lv_obj_t *make_inline_badge(lv_obj_t *parent, const char *text, lv_color_t bg)
{
    lv_obj_t *badge = make_label(parent, text, FONT_TINY, lv_color_white());
    lv_obj_add_style(badge, &style_badge, 0);
    lv_obj_set_style_bg_color(badge, bg, 0);
    return badge;
}

static void build_codex_page(lv_obj_t *tile)
{
    lv_obj_set_flex_flow(tile, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(tile, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_row(tile, 6, 0);
    lv_obj_set_style_pad_top(tile, 6, 0);
    lv_obj_set_style_pad_bottom(tile, 4, 0);
    disable_scroll(tile);

    lv_obj_t *panels = make_transparent_row(tile, SCREEN_WIDTH - 16, SIDE_PANEL_HEIGHT,
                                            LV_FLEX_ALIGN_SPACE_EVENLY, 16);
    make_usage_panel(panels, "5h Usage", &codex_label_5h_pct, &codex_bar_5h,
                     &codex_label_5h_remaining, &codex_label_5h_reset);
    make_usage_panel(panels, "Weekly Usage", &codex_label_weekly_pct, &codex_bar_weekly,
                     &codex_label_weekly_remaining, &codex_label_weekly_reset);

    lv_obj_t *strip = make_transparent_row(tile, SCREEN_WIDTH - 32, PAGE_STRIP_HEIGHT - 10,
                                           LV_FLEX_ALIGN_START, 18);
    codex_label_plan_badge = make_inline_badge(strip, "plan", COLOR_MUTED);
    codex_label_limit = make_label(strip, "Limit --", FONT_SMALL, COLOR_TEXT_SECONDARY);
    codex_label_credits = make_label(strip, "Credits --", FONT_SMALL, COLOR_TEXT_SECONDARY);
    codex_label_availability = make_label(strip, "Availability --", FONT_SMALL, COLOR_TEXT_SECONDARY);
}

static void build_claude_page(lv_obj_t *tile)
{
    lv_obj_set_flex_flow(tile, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(tile, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_row(tile, 6, 0);
    lv_obj_set_style_pad_top(tile, 6, 0);
    lv_obj_set_style_pad_bottom(tile, 4, 0);
    disable_scroll(tile);

    lv_obj_t *panels = make_transparent_row(tile, SCREEN_WIDTH - 16, SIDE_PANEL_HEIGHT,
                                            LV_FLEX_ALIGN_SPACE_EVENLY, 16);
    make_usage_panel(panels, "5h Usage", &claude_label_5h_pct, &claude_bar_5h,
                     &claude_label_5h_remaining, &claude_label_5h_reset);
    make_usage_panel(panels, "7d Usage", &claude_label_weekly_pct, &claude_bar_weekly,
                     &claude_label_weekly_remaining, &claude_label_weekly_reset);

    lv_obj_t *strip = make_transparent_row(tile, SCREEN_WIDTH - 32, PAGE_STRIP_HEIGHT - 10,
                                           LV_FLEX_ALIGN_START, 18);

    claude_label_model_badge = make_inline_badge(strip, "model", COLOR_CLAUDE);

    lv_obj_t *ctx_wrap = lv_obj_create(strip);
    lv_obj_add_style(ctx_wrap, &style_row_transparent, 0);
    lv_obj_set_size(ctx_wrap, MINI_BAR_WIDTH + 60, 24);
    lv_obj_set_flex_flow(ctx_wrap, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(ctx_wrap, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_column(ctx_wrap, 8, 0);
    disable_scroll(ctx_wrap);

    make_label(ctx_wrap, "ctx", FONT_SMALL, COLOR_TEXT_SECONDARY);
    claude_bar_ctx = lv_bar_create(ctx_wrap);
    lv_obj_set_size(claude_bar_ctx, MINI_BAR_WIDTH, MINI_BAR_HEIGHT);
    lv_obj_add_style(claude_bar_ctx, &style_bar_bg, LV_PART_MAIN);
    lv_obj_add_style(claude_bar_ctx, &style_bar_indicator, LV_PART_INDICATOR);
    lv_bar_set_range(claude_bar_ctx, 0, 100);
    lv_bar_set_value(claude_bar_ctx, 0, LV_ANIM_OFF);
    claude_label_ctx = make_label(ctx_wrap, "--%", FONT_SMALL, COLOR_TEXT_SECONDARY);

    claude_label_cache = make_label(strip, "cache --%", FONT_SMALL, COLOR_CACHE);
    claude_label_limit = make_label(strip, "Limit --", FONT_SMALL, COLOR_TEXT_SECONDARY);
    claude_label_availability = make_label(strip, "Availability --", FONT_SMALL, COLOR_TEXT_SECONDARY);
}

static void build_content(lv_obj_t *screen)
{
    tileview = lv_tileview_create(screen);
    lv_obj_set_size(tileview, SCREEN_WIDTH, CONTENT_PANEL_HEIGHT);
    lv_obj_align(tileview, LV_ALIGN_TOP_MID, 0, TAB_BAR_HEIGHT);
    lv_obj_set_style_bg_opa(tileview, LV_OPA_TRANSP, 0);
    lv_obj_set_style_border_width(tileview, 0, 0);
    lv_obj_set_style_pad_all(tileview, 0, 0);
    lv_obj_set_scrollbar_mode(tileview, LV_SCROLLBAR_MODE_OFF);

    tile_widgets[PAGE_CODEX] = lv_tileview_add_tile(tileview, 0, 0, LV_DIR_HOR);
    tile_widgets[PAGE_CLAUDE] = lv_tileview_add_tile(tileview, 1, 0, LV_DIR_HOR);

    build_codex_page(tile_widgets[PAGE_CODEX]);
    build_claude_page(tile_widgets[PAGE_CLAUDE]);

    lv_obj_add_event_cb(tileview, on_tileview_changed, LV_EVENT_VALUE_CHANGED, nullptr);
}

static void build_bottom_bar(lv_obj_t *screen)
{
    lv_obj_t *bottom = make_band(screen, SCREEN_WIDTH, BOTTOM_BAR_HEIGHT);
    lv_obj_align(bottom, LV_ALIGN_BOTTOM_MID, 0, 0);
    lv_obj_set_flex_flow(bottom, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(bottom, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);

    lv_obj_t *sys_row = make_transparent_row(bottom, 780, 44, LV_FLEX_ALIGN_CENTER, 36);
    label_cpu = make_label(sys_row, "CPU --%", FONT_SMALL, COLOR_TEXT_SECONDARY);
    label_ram = make_label(sys_row, "RAM --%", FONT_SMALL, COLOR_TEXT_SECONDARY);
}

void ui_init()
{
    create_styles();

    lv_obj_t *screen = lv_scr_act();
    lv_obj_add_style(screen, &style_bg, 0);
    lv_obj_set_style_pad_all(screen, 0, 0);
    disable_scroll(screen);

    build_top_bar(screen);
    build_content(screen);
    build_bottom_bar(screen);

    stale_overlay = lv_obj_create(screen);
    lv_obj_add_style(stale_overlay, &style_overlay, 0);
    lv_obj_set_size(stale_overlay, SCREEN_WIDTH, SCREEN_HEIGHT);
    lv_obj_align(stale_overlay, LV_ALIGN_CENTER, 0, 0);
    disable_scroll(stale_overlay);
    lv_obj_add_flag(stale_overlay, LV_OBJ_FLAG_HIDDEN);

    lv_obj_t *stale_text = make_label(stale_overlay, "STALE", FONT_HUGE, lv_color_white());
    lv_obj_center(stale_text);

    set_active_tab(PAGE_CODEX, LV_ANIM_OFF);
    apply_active_tab_styles(PAGE_CODEX);
}

static void update_progress(lv_obj_t *bar, lv_obj_t *pct_label, int percent)
{
    lv_bar_set_value(bar, percent, LV_ANIM_OFF);
    lv_color_t color = get_progress_color(percent);
    lv_obj_set_style_bg_color(bar, color, LV_PART_INDICATOR);
    lv_obj_set_style_text_color(pct_label, color, 0);
}

static void update_codex_page(const CodexState &c)
{
    char buf[128];

    snprintf(buf, sizeof(buf), "%d%%", c.primary_used_percent);
    lv_label_set_text(codex_label_5h_pct, buf);
    snprintf(buf, sizeof(buf), "Remaining %d%%", c.primary_remaining_percent);
    lv_label_set_text(codex_label_5h_remaining, buf);
    snprintf(buf, sizeof(buf), "Reset %s", c.primary_reset_time.c_str());
    lv_label_set_text(codex_label_5h_reset, buf);
    update_progress(codex_bar_5h, codex_label_5h_pct, c.primary_used_percent);

    snprintf(buf, sizeof(buf), "%d%%", c.secondary_used_percent);
    lv_label_set_text(codex_label_weekly_pct, buf);
    snprintf(buf, sizeof(buf), "Remaining %d%%", c.secondary_remaining_percent);
    lv_label_set_text(codex_label_weekly_remaining, buf);
    snprintf(buf, sizeof(buf), "Reset %s", c.secondary_reset_time.c_str());
    lv_label_set_text(codex_label_weekly_reset, buf);
    update_progress(codex_bar_weekly, codex_label_weekly_pct, c.secondary_used_percent);

    lv_obj_set_style_bg_color(codex_label_plan_badge, get_plan_color(c.plan.c_str()), 0);
    lv_label_set_text(codex_label_plan_badge, c.plan.c_str());

    snprintf(buf, sizeof(buf), "Limit %s", c.rate_limit_reached_type.c_str());
    lv_label_set_text(codex_label_limit, buf);
    lv_obj_set_style_text_color(codex_label_limit,
        c.rate_limit_reached_type == "OK" ? COLOR_TEXT_SECONDARY : COLOR_WARNING, 0);

    snprintf(buf, sizeof(buf), "Credits %d", c.credits_balance);
    lv_label_set_text(codex_label_credits, buf);
    snprintf(buf, sizeof(buf), "Availability %s", c.availability.c_str());
    lv_label_set_text(codex_label_availability, buf);
}

static void update_claude_page(const ClaudeState &c)
{
    char buf[128];

    snprintf(buf, sizeof(buf), "%d%%", c.primary_used_percent);
    lv_label_set_text(claude_label_5h_pct, buf);
    snprintf(buf, sizeof(buf), "Remaining %d%%", c.primary_remaining_percent);
    lv_label_set_text(claude_label_5h_remaining, buf);
    lv_label_set_text(claude_label_5h_reset, c.primary_reset_time.c_str());
    update_progress(claude_bar_5h, claude_label_5h_pct, c.primary_used_percent);

    snprintf(buf, sizeof(buf), "%d%%", c.secondary_used_percent);
    lv_label_set_text(claude_label_weekly_pct, buf);
    snprintf(buf, sizeof(buf), "Remaining %d%%", c.secondary_remaining_percent);
    lv_label_set_text(claude_label_weekly_remaining, buf);
    lv_label_set_text(claude_label_weekly_reset, c.secondary_reset_time.c_str());
    update_progress(claude_bar_weekly, claude_label_weekly_pct, c.secondary_used_percent);

    lv_label_set_text(claude_label_model_badge,
                      c.current_model.length() > 0 ? c.current_model.c_str() : "model");

    lv_bar_set_value(claude_bar_ctx, c.ctx_used_percent, LV_ANIM_OFF);
    lv_color_t ctx_color = get_progress_color(c.ctx_used_percent);
    lv_obj_set_style_bg_color(claude_bar_ctx, ctx_color, LV_PART_INDICATOR);
    snprintf(buf, sizeof(buf), "%d%%", c.ctx_used_percent);
    lv_label_set_text(claude_label_ctx, buf);
    lv_obj_set_style_text_color(claude_label_ctx, ctx_color, 0);

    snprintf(buf, sizeof(buf), "cache %d%%", c.cache_hit_percent);
    lv_label_set_text(claude_label_cache, buf);

    snprintf(buf, sizeof(buf), "Limit %s", c.rate_limit_reached_type.c_str());
    lv_label_set_text(claude_label_limit, buf);
    lv_obj_set_style_text_color(claude_label_limit,
        c.rate_limit_reached_type == "OK" ? COLOR_TEXT_SECONDARY : COLOR_WARNING, 0);

    snprintf(buf, sizeof(buf), "Availability %s", c.availability.c_str());
    lv_label_set_text(claude_label_availability, buf);
}

static void update_bottom_bar(const PcState &p)
{
    char buf[128];

    snprintf(buf, sizeof(buf), "CPU %.1f%%", p.cpu_percent);
    lv_label_set_text(label_cpu, buf);

    snprintf(buf, sizeof(buf), "RAM %.1f%%", p.ram_percent);
    lv_label_set_text(label_ram, buf);
}

void ui_update(const MonitorState &state)
{
    update_codex_page(state.codex);
    update_claude_page(state.claude);
    update_bottom_bar(state.pc);

    lv_label_set_text(label_timestamp,
                      state.last_update_ts.length() > 0 ? state.last_update_ts.c_str() : "--");
}

void ui_set_stale(bool stale)
{
    if (stale) {
        lv_obj_clear_flag(stale_overlay, LV_OBJ_FLAG_HIDDEN);
        lv_label_set_text(label_stale, "STALE");
        lv_obj_set_style_text_color(label_stale, COLOR_DANGER, 0);
    } else {
        lv_obj_add_flag(stale_overlay, LV_OBJ_FLAG_HIDDEN);
        lv_label_set_text(label_stale, "");
    }
}

void ui_set_usb_connected(bool connected)
{
    if (connected) {
        lv_label_set_text(label_usb, "USB OK");
        lv_obj_set_style_text_color(label_usb, COLOR_NORMAL, 0);
    } else {
        lv_label_set_text(label_usb, "USB --");
        lv_obj_set_style_text_color(label_usb, COLOR_TEXT_SECONDARY, 0);
    }
}
