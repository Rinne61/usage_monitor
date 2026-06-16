# usage_monitor

桌面硬件用量仪表盘：用一块 Waveshare ESP32-S3 触摸屏，实时显示 **Codex** 与 **Claude Code** 的额度/上下文用量，以及本机 CPU / RAM / 活动窗口 / 锁屏状态。

![Codex USB Monitor dashboard running on Waveshare ESP32-S3-Touch-LCD-4.3B](codex-usb-monitor/docs/assets/dashboard-example.jpg)

主项目在 [`codex-usb-monitor/`](codex-usb-monitor/)，完整文档（USB 协议、数据源、自动亮度、排错）见 [codex-usb-monitor/README.md](codex-usb-monitor/README.md)。安装入口分为 [Linux](codex-usb-monitor/docs/install/linux.md) 和 [macOS](codex-usb-monitor/docs/install/macos.md) 两份子文档。

## 开源信息

- License: [MIT](LICENSE)
- 第三方依赖说明: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- 贡献指南: [CONTRIBUTING.md](CONTRIBUTING.md)
- 安全披露: [SECURITY.md](SECURITY.md)
- 隐私与安全边界: [codex-usb-monitor/docs/privacy-and-security.md](codex-usb-monitor/docs/privacy-and-security.md)

## 组成

- **firmware/** — ESP32-S3 固件（PlatformIO · Arduino-ESP32 3.x · LVGL v8 · ArduinoJson）。通过 USB CDC 串口接收逐行 JSON，本地渲染 800×480 两标签页 UI（Codex / Claude），无需 PC 推像素。
- **pc-bridge/** — Node.js 桥接进程。每秒采集 Codex 用量、Claude Code 用量（经官方 `statusLine` hook，**零额外 API 调用、零 token 成本**）、CPU/RAM/活动窗口/锁屏状态，打包成一条 JSON 经串口下发给固件。

## 数据流

```text
PC bridge（Codex/Claude 用量 + 本机状态）
        │  USB CDC 串口，一行一个 JSON 对象
        ▼
ESP32-S3 固件（ArduinoJson → LVGL 仪表盘）
```

仅 USB，无 Wi-Fi / MQTT / HTTP。**Codex 与 Claude 的凭证只留在 PC 端，绝不写入固件。**

## 快速开始

固件：

```bash
cd codex-usb-monitor/firmware
pio run -t upload      # 板型：Waveshare ESP32-S3-Touch-LCD-4.3B
```

PC 桥接：

```bash
cd codex-usb-monitor/pc-bridge
npm run setup:linux    # Linux 二选一
npm run setup:macos    # macOS 二选一
npm run start:linux    # Linux 对应运行
npm run start:macos    # macOS 对应运行
```

## 显示内容

- **Codex 页**：5 小时 / 每周用量进度条，套餐徽章、Limit、Credits、可用额度。
- **Claude 页**：5h / 7d 用量条，模型徽章、上下文 `ctx` 迷你条、缓存命中率、Limit。
- **底部全局栏**：活动窗口、CPU、RAM。
- **自动亮度**：检测到桌面锁屏（`Win+L` / GNOME / KDE / macOS）时背光归零，解锁恢复。

> 注：仓库已忽略 `firmware/.pio/`（构建产物 ~400M）、`pc-bridge/node_modules/`、本地 `.env`、Codex/Claude 本地设置和文档同步缓存。克隆后按上面的步骤本地重建即可。
