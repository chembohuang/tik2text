# Tik2Text Chrome & Edge Extension (`v1.1.0`)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install%20v1.1.0-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/lhkgobekjlpfdpabkfgmjndobkmbjjld)
[![Website](https://img.shields.io/badge/Web%20App-tik2text.com-10B981)](https://tik2text.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Open-source Chrome / Edge browser extension for **[Tik2Text](https://tik2text.com)** — send any public **TikTok** or **Douyin (抖音)** video link (or batch-select multiple videos on a Douyin creator profile) to Tik2Text AI for clean punctuated transcripts and `TXT` / `SRT` export.

[English](#features) · [中文说明](#中文说明)

![Tik2Text Extension Popup](screenshots/01-extension-popup-1280x800.png)

---

## Features

- **One-Click Single Video Extraction**: Automatically detects public TikTok & Douyin video links in your active tab, or right-click any video/link → **Transcribe this video on Tik2Text**.
- **Douyin Creator Profile Batch Picker (`v1.1.0`)**: Open any Douyin creator profile (`/user/*`), click the floating Tik2Text button, check up to **10 videos** across virtual-scrolled pages without losing selections, and send them all to Tik2Text in one click.
- **Zero Cookies & Strict Privacy**: Does **not** read your TikTok/Douyin cookies, does **not** scrape in the background, and stores only your UI language (`zh` / `en`) plus a 5-minute temporary batch handoff in `chrome.storage.local` (deleted immediately after prefill).
- **Bilingual UI**: Full English & Simplified Chinese support (`_locales/en` and `_locales/zh_CN`).

## Install

### Option 1: Chrome Web Store (Recommended)
Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/lhkgobekjlpfdpabkfgmjndobkmbjjld) (works on Chrome, Edge, Brave, Arc, and other Chromium browsers).

### Option 2: Load Unpacked from Source
1. Clone this repository:
   ```bash
   git clone https://github.com/chembohuang/tik2text.git
   ```
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the `src/` directory.

## Run Tests

Zero external dependencies — runs directly with Node.js built-in test runner:

```bash
node --test tests/utils.test.mjs
```

## Free Browser Utilities on Tik2Text

Alongside AI video & audio transcription, Tik2Text also provides free 100% client-side tools for short-form video creators:

- **[AI Video to Text (EN)](https://tik2text.com)** / **[抖音 & TikTok 视频文案提取 (中文)](https://tik2text.com/zh)** — Paste a public link to transcribe speech with punctuation & export `TXT` / `SRT` (no sign-up, free daily allowance).
- **[Free SRT / VTT / LRC Subtitle Converter](https://tik2text.com/srt-to-txt)** ([中文版](https://tik2text.com/zh/srt-to-txt)) — Strip timestamps to plain text, convert `SRT ↔ VTT` or `LRC → SRT`, and shift timings locally.
- **[Video Script Duration Calculator & Free Teleprompter](https://tik2text.com/speech-duration-calculator)** ([中文版](https://tik2text.com/zh/speech-duration-calculator)) — Estimate speaking length by WPM / CJK characters, preview your 3-second hook, and launch a full-screen mirror teleprompter.
- **[Short Video Script Templates & 100 Sales Hooks](https://tik2text.com/script-templates)** ([中文口播模板库](https://tik2text.com/zh/script-templates)).

---

## 中文说明

![Tik2Text 中文弹窗截图](screenshots/02-extension-popup-zh-1280x800.png)

**[Tik2Text](https://tik2text.com/zh)** 官方开源 Chrome / Edge 浏览器扩展（MIT 协议），专注帮短视频创作者高效提取抖音和 TikTok 公开视频口播文案：

- **单条视频一键提取**：打开任意抖音或 TikTok 视频页，点击扩展图标或右键菜单即可自动带入 Tik2Text 转写带标点逐字稿，支持导出 `TXT` / `SRT` 字幕。
- **抖音博主主页批量勾选（`v1.1.0` 新增）**：打开任意抖音博主主页（`douyin.com/user/*`），点击右下角悬浮按钮，边滑边勾选最多 **10 条作品**（兼容虚拟滚动与 SPA 路由切换，自动排除喜欢列表和推荐流），一键带入网页版批量转文字。
- **隐私安全**：完全免登录抖音账号，不读取任何 Cookie，无后台抓包，仅在用户主动点击时传递公开视频链接。

### 安装方式
- **Chrome 商店安装**：[点击前往 Chrome Web Store](https://chromewebstore.google.com/detail/lhkgobekjlpfdpabkfgmjndobkmbjjld)
- **离线 ZIP 下载 / 源码加载**：可在 [tik2text.com/zh#browser-extension](https://tik2text.com/zh#browser-extension) 下载离线包，或 clone 本仓库后在 `chrome://extensions` / `edge://extensions` 开启「开发者模式」→ 加载本仓库的 `src/` 目录。

### 隐私与反馈
- 隐私政策：[https://tik2text.com/privacy](https://tik2text.com/privacy)
- 欢迎提 Issue 或 PR 一起改进！
