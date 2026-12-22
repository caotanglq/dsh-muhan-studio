<div align="center">
  <img src="icon.svg" width="76" height="76" alt="沐涵成稿台图标">
  <h1>沐涵成稿台 · dsh-muhan-studio</h1>
  <p><b>公众号全流程工作台：找热点、对标选题、备稿、改稿、质检、生图、排版、直推草稿箱，一稿多发。</b></p>
  <p>DeepSeek Harness（DSH）插件 · 也可独立本地运行 · MIT 开源免费</p>
  <p>
    <a href="https://github.com/caotanglq/dsh-muhan-studio">GitHub</a> ·
    <a href="SPONSOR.md">赞赏支持</a> ·
    公众号「沐涵创作日记」
  </p>
</div>

## 这是什么

沐涵成稿台是给公众号作者的一站式写作工作台：从「今天写什么」开始，到文章进草稿箱结束，中间每一步都在同一个界面里完成，不用在十几个工具之间来回复制。

它基于 [lqshow/dsh-wechat-studio](https://github.com/lqshow/dsh-wechat-studio)（MIT）二次开发，保留原版成熟的备稿、改稿、质检、排版与一稿多发能力，并新增了面向中文创作者选题与低门槛上手的功能（见下「二创新增」）。感谢原作者林月半子开源。

## 功能一览

### 选题：先知道写什么
- **热点榜**：微博热搜、百度热搜、今日头条、抖音热点、X 热点、AI 中文圈、IT之家七个源一页看完，带热度与原文链接；看到能写的，一键「存选题」或「送进备稿」。
- **公众号对标**：预置 41 个对标账号（按 AI 工具/科技、职场成长、情感生活、财经商业、健康养生、育儿教育、文化读书分类），可手动增删、筛选、搜索；爆款文章链接收藏成选题库，一键送进备稿。

### 写作与成稿
- **备稿**：选题袋 + 纸条速记，热点与对标选题直接落进来。
- **按段改稿**：对话式改稿、纸面按段精修、标题候选。
- **朱雀质检**：AI 痕迹检测与逐段改写建议。
- **Obsidian 带图导入**：Markdown 与配图一起拖进来，`![[图片]]` 双链和相对路径配图自动识别、去重、成块。

### 图片：零门槛
- **本地图床模式**（默认）：不用注册任何第三方图床，图片存本地即可插入预览；推送草稿箱时自动上传到公众号图床替换。想用 Cloudinary / Cloudflare R2 也可以在设置里切换。
- **生图暗房**：封面与正文插图生成、版本链管理、多模型接入。

### 排版与发布
- **公众号排版**：15 套正文皮肤 × 15 色、开头横幅、配图框，实时预览。
- **草稿箱直推**：官方 API 推送到公众号草稿箱，本地图片自动转存公众号图床，支持「阅读原文」链接；最后点发布仍在公众号后台由你确认。
- **一稿多发**：派生小红书图文、公众号贴图等。
- **排期与复盘**：发布排期、数据复盘。
- 文章列表支持创建副本、归档与**直接删除**（带确认）。

## 安装

### 方式一：DeepSeek Harness 插件（推荐）

在 DeepSeek Harness「插件 → 添加插件」中搜索 **`dsh-muhan-studio`** 一键安装；或命令行安装（需要 DSH `>=0.2.1-rc.5 <0.4.0`，Node >= 20，pnpm，macOS / Windows / Linux 通用）：

```bash
# 桌面版（安装前请完全退出 DeepSeek Harness，完成后重新打开）
dsh plugin --profile desktop add dsh-muhan-studio

# 网页版（安装完成后重启 dsh web）
dsh plugin --profile web add dsh-muhan-studio
```

首次安装若 pnpm 拦截构建脚本（prepare），按提示把打印的 key 加入 profile 目录 `pnpm-workspace.yaml` 的 `allowBuilds`，再重跑同一条命令。装完必须完全重启 DeepSeek Harness / dsh web，只刷新页面不够。

### 方式二：Antigravity MCP App

```bash
agy plugin install https://github.com/caotanglq/dsh-muhan-studio
```

### 方式三：本地独立运行

```bash
git clone https://github.com/caotanglq/dsh-muhan-studio.git
cd dsh-muhan-studio
npm ci --ignore-scripts
npm run build
node scripts/dev.mjs   # 打开 http://127.0.0.1:4173
```

命令行入口：`muhan-studio`（兼容旧名 `wechat-studio`），见 `bin/` 与 `src/cli.js` 的 `--help`。

> 安全提示：公众号 AppID/AppSecret 与各模型 API Key 只填在你自己电脑的本地设置里，不要填进任何在线演示环境，也不要把配置文件发给别人。

## 二创新增（相对原版）

- 本地图床模式（默认零配置，草稿推送自动转公众号图床）
- Obsidian 带图导入（双链/相对路径配图、去重、图片单独成块）
- 公众号对标模块（预置账号库 + 选题库 + 送进备稿）
- 热点榜（七源聚合、存选题/送进备稿）
- 文章直接删除、图库本地图片识别修复
- 草稿推送支持「阅读原文」链接、本地配图自动上传脚本
- 品牌与默认作者更换为「沐涵创作日记 / 草堂」，设置里可清除已保存凭证

## 致谢与协议

- 本项目基于 [lqshow/dsh-wechat-studio](https://github.com/lqshow/dsh-wechat-studio) 二次开发，原项目作者：林月半子（林月半子的AI笔记），MIT 协议。原版权声明保留在 [LICENSE](LICENSE) 中。
- 热点榜形态参考了 [KKKKhazix/AIHOT](https://github.com/KKKKhazix/AIHOT)（MIT）的多信源热点思路，实现为轻量聚合；对标模块形态参考了公众号对标账号库类工具，数据为自建整理，未复制其代码与数据。

## 支持作者

工具免费开源。如果它帮你省下了时间，欢迎扫码请作者喝杯咖啡，或关注公众号「**沐涵创作日记**」：

<p align="center">
  <img src="docs/assets/wechat-sponsor.jpg" width="220" alt="微信赞赏码：草堂"><br>
  <sub>微信扫码赞赏 · <b>草堂</b></sub>
</p>
