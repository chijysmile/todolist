# TodoWidget

一个常驻桌面的**待办事项小组件**：平时是一个小小的悬浮球，点开就是玻璃质感的待办卡片，收起后不占地方。基于 Electron + React + TypeScript 构建，液态玻璃（Liquid Glass）视觉风格，支持浅色 / 深色主题。

![tech](https://img.shields.io/badge/Electron-33-blue) ![react](https://img.shields.io/badge/React-18-61dafb) ![ts](https://img.shields.io/badge/TypeScript-5-3178c6) ![license](https://img.shields.io/badge/license-MIT-green)

## 功能特性

- **悬浮球 ⇄ 卡片**：平时缩成悬浮球停在桌面任意位置，点击展开为待办卡片；可拖动、可记忆位置（重启恢复）
- **待办管理**
  - 回车快速添加；**双击**文字原地编辑（Enter 保存 / Esc 取消）
  - **优先级**：行内旗帜按钮循环切换 高 → 中 → 低 → 无，左侧显示彩色玻璃竖条（红 / 橙 / 蓝），列表自动按优先级排序
  - **期限**：不限期 / 今天 / 剩余 1–31 天；当天到期显示"今天"，过期标红；到期当天 / 过期时发**系统通知**（点通知唤出卡片，可在设置中心关闭）
  - **全选模式**：一键全选 / 取消全选，批量完成或删除
  - **已完成折叠区**：勾选后带弹入动效沉入底部「已完成 (n)」，默认收起，可展开 / 一键清除
- **液态玻璃 UI**：iOS 风格进度条（已完成占比）、玻璃质感按钮与高亮；深色模式完整适配（跟随系统 / 手动三态切换）
- **静默时间**：卡片展开且无操作达到设定时长（1 / 3 / 5 分钟、半小时、1 小时、永久）后自动收回悬浮球
- **个人设置中心**：语言（中文 / English）、主题、悬浮球与托盘图标（可上传自定义 PNG）、卡片背景图、静默时间、到期提醒开关
- **桌面集成**：系统托盘（显示 / 隐藏 / 退出）、始终置顶、贴边拖拽缩放（边缘热区 17px）、文件原子写入

## 快速开始

```bash
npm install
npm run dev        # 开发模式
npm run build      # 仅编译（electron-vite build）
npm run package    # 打包 Windows 安装包 + 便携版 → dist/
```

Windows 打包产物：

- `dist/TodoWidget Setup 0.1.0.exe` — NSIS 安装包（可选安装目录、桌面快捷方式）
- `dist/TodoWidget 0.1.0.exe` — 便携版（免安装，双击即用，支持 `--silent` 静默启动）

> 国内网络打包时可设置镜像：`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/` 与 `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`。
> 若打包报 `winCodeSign` 解压 `darwin/*.dylib` 符号链接权限错误，可用 `tools/7za-shim.cs` 垫片（编译后替换 `node_modules/7zip-bin/win/x64/7za.exe`，原文件改名为 `7za-real.exe`）跳过符号链接失败。

## 数据与配置

所有数据保存在 `%APPDATA%\TodoWidget\`（原子写入，tmp + rename）：

| 文件 | 内容 |
|---|---|
| `todos.json` | 待办列表 |
| `settings.json` | 设置中心各项设置 |
| `window-state.json` | 窗口位置 / 尺寸 / 主题 / 悬浮球状态 |
| `notified.json` | 已发送的到期提醒去重记录 |

## 目录结构

```
src/
├─ main/          # 主进程：窗口、托盘、悬浮球、设置存储、到期提醒
│  ├─ index.ts
│  ├─ reminders.ts
│  ├─ settings.ts
│  ├─ state.ts
│  ├─ store.ts
│  └─ tray.ts
├─ preload/       # contextBridge 暴露的 window.api
├─ renderer/      # 界面：React 18 + 手写 CSS（液态玻璃主题变量）
└─ shared/        # 跨进程共享类型
build/            # 图标等打包资源
tools/            # 图标生成脚本、打包垫片等开发小工具
```

## License

MIT
