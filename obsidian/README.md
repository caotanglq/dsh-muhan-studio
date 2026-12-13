# WeChat Studio · 公众号成稿台 (Obsidian Plugin)

Format your current Markdown note into WeChat Official Account (微信公众号) layouts right inside Obsidian — live side-pane preview with 15 editorial styles & 15 curated ink palettes (+ custom hex), one-click rich-text copy, and direct WeChat Official Account Draft Box publishing with real-time stage progress and Colophon slip export.

> **Source & Issue Tracker**: This plugin is built and maintained as part of the [dsh-wechat-studio](https://github.com/lqshow/dsh-wechat-studio) monorepo. Please open bug reports and feature requests in [dsh-wechat-studio/issues](https://github.com/lqshow/dsh-wechat-studio/issues).

## Features (English)

- **Zero-config live preview**: Opens in the right sidebar, follows your active Markdown note, and shares the exact layout engine with WeChat Studio (DSH / Antigravity / CLI / Chrome).
- **15 editorial styles & 15 ink palettes + custom hex**: Switch styles and ink colors from the floating preview atelier; per-note overrides are saved cleanly to `wechat-*` frontmatter fields without touching your note body.
- **Obsidian syntax support**: Converts `![[image.png]]`, relative image links, `[[wikilinks]]`, callouts (`> [!tip]`, `> [!warning]`, etc.), `%%comments%%`, and `==highlights==`.
- **Three-tier image handling**:
  - No config: copies HTML and clearly lists any local/missing images that need manual upload.
  - Cloudinary configured: automatically uploads local images & Feishu temporary images on copy (with SHA-256 deduplication cache), or transfers Feishu links back into the note on demand.
  - WeChat Official Account credentials configured: pushes directly to your Draft Box (`api.weixin.qq.com`) with 4-stage live progress (`验印 → 封样 → 传图 → 入匣`), per-image thumbnails, automatic >1 MB compression, transient retry, in-place failed-image re-upload, and an exportable 2× PNG Colophon proof slip.
- **Desktop only**: Requires Obsidian desktop `1.11.4+` (`isDesktopOnly: true`).

## Network Usage & Privacy

This plugin collects **zero telemetry or analytics**. Network requests happen **only** when you explicitly trigger an action:

1. **Copy to WeChat** (only if Cloudinary is configured): uploads local/Feishu images to `api.cloudinary.com`.
2. **Push to WeChat Draft Box** (only if WeChat Official Account AppID/AppSecret are configured): calls `api.weixin.qq.com` and downloads remote images referenced in the current note to upload them to WeChat media storage.
3. **Settings verification buttons**: "Test upload" (`api.cloudinary.com`) and "Verify credentials" (`api.weixin.qq.com`).

API secrets (`cloudinary.apiSecret`, `mp.appSecret`) are stored in Obsidian's built-in `app.secretStorage` keychain and are never written to `data.json` when `secretStorage` is available.

---

## 中文说明

在 Obsidian 里打开一篇笔记，右侧面板就是公众号排版预览；一键复制进公众号后台，或推送到草稿箱。排版引擎与成稿台 DSH / Antigravity / CLI / Chrome 各端完全一致。

- 仅桌面版（`isDesktopOnly`），需要 Obsidian `1.11.4` 及以上。
- 不填任何 API Key 即可预览和复制。

### 安装方式

- **Obsidian 社区插件市场（上架后）**：在「设置 → 第三方插件 → 浏览」搜索 **公众号成稿台** 安装启用。
- **手动安装 / BRAT 内测**：
  - 使用 **BRAT** 添加发布仓库 `lqshow/wechat-studio-obsidian`；或
  - 从 GitHub Releases 下载 `main.js`、`manifest.json`、`styles.css`，放到 vault 的 `.obsidian/plugins/wechat-studio/` 目录中，在「设置 → 第三方插件」启用。
- **从主仓库源码构建**：
  ```bash
  git clone https://github.com/lqshow/dsh-wechat-studio.git
  cd dsh-wechat-studio
  npm ci
  npm run build:obsidian
  ```

### 用法

- 点击左侧功能区的报纸图标，或通过命令面板执行「打开公众号排版预览」。
- 顶部联排调色台可直观预览并切换 15 套版式与 15 套主题墨色（支持自定义 `#HEX`）；单篇覆盖写入笔记 frontmatter 的 `wechat-style`、`wechat-theme`、`wechat-color`，绝不改动正文。
- 点「复制到公众号」后，直接粘贴到公众号后台编辑器。
- 点「推送草稿箱」可实时查看 `验印 → 封样 → 传图 → 入匣` 四阶段与逐图底片进度、一键补传失败图片，并在首次推送完成后弹出「付梓校样单」（支持三纸色、长票/横笺、复制图片与导出 2× PNG）。
  - 标题优先级：frontmatter `title` > 正文第一个 H1 > 文件名。
  - 封面图：frontmatter `wechat-cover`（vault 内 PNG/JPG，支持 `[[封面.png]]`），未指定时自动使用占位图。

支持的 Obsidian 写法：`![[图.png]]`、相对路径图片、`[[双链]]`（转成纯文本）、callout（`> [!warning]` 等映射为引擎提示框）、`%%注释%%`（自动剔除）、`==高亮==`。嵌入笔记 `![[另一篇]]` 暂不支持。

### 图片处理机制

| 你的配置 | 本机图片 | 网络图片 |
| --- | --- | --- |
| 什么都没配 | 复制前明确提醒需手动补传的图片；预览中虚线框标注 | 粘贴到公众号时由微信转存 |
| 配了 Cloudinary | 复制时自动上传并替换（笔记原文不改），支持一键转存飞书临时图 | 同上 |
| 配了公众号 AppID / AppSecret | 「推送草稿箱」自动将本机图与网络图全部转存至微信图床（超 1 MB 自动压缩） | 同左 |

> 推草稿前请确保已将本机公网 IP 加入公众号后台「IP 白名单」；如遇 40164 报错，送印单会直接提取出口 IP 并提供一键复制。

### 联网与隐私

插件**不收集任何使用数据**，仅在你主动点击按钮时联网：
- 点「复制到公众号」/「转存飞书图片」（已配 Cloudinary）：访问 `api.cloudinary.com`；
- 点「推送草稿箱」：访问 `api.weixin.qq.com` 并拉取正文中的外链图片转存；
- 设置页的「测试上传」「验证凭证」按钮。

密钥优先保存在 Obsidian 系统密钥存储（`app.secretStorage`）中，不写入 vault 内的 `data.json`。
