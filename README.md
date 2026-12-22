<!-- openclaw-integrable: id=openmedia-cli version=1 platform=electron argv-marker=cli -->

<p align="center">
  <img src="./lib/icons/icon.png" alt="OpenMedia Logo" width="120" />
</p>

<h1 align="center">OpenMedia</h1>

<p align="center">
  <strong>开源、本地优先的多平台自媒体矩阵发布与数据管理工具</strong><br />
  Electron 桌面端 · CLI 命令行 · 内置 HTTP API · MCP Server · AI Agent 编排
</p>

<p align="center">
  <img src="./src/renderer/layout/components/Sidebar/ptcion/dy.png" alt="抖音" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/ks.png" alt="快手" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/sph.png" alt="视频号" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/xhs.png" alt="小红书" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/blbl.jpeg" alt="哔哩哔哩" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/bjh.png" alt="百家号" width="32" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/tt.png" alt="头条号" width="32" />
</p>

<p align="center">
  <a href="./LICENSE"><img alt="License: GPL-2.0-only" src="https://img.shields.io/badge/license-GPL--2.0--only-blue.svg" /></a>
  <img alt="Node.js 20" src="https://img.shields.io/badge/node-20-339933.svg" />
  <img alt="Electron 24" src="https://img.shields.io/badge/electron-24-47848F.svg" />
  <img alt="MCP Supported" src="https://img.shields.io/badge/MCP-10%20Tools-6d28d9.svg" />
</p>

---

**OpenMedia** 基于开源项目 [MatrixMedia（矩媒）](https://github.com/hanliang97/MatrixMedia)（v0.15.0，GPL-2.0-only）深度二次开发与持续演进，面向创作者、矩阵运营团队与 AI 自动化工作流。账号 Cookie、发布记录与统计快照**全部保存在本机**，支持 **GUI 图形界面、CLI 命令行、内置 HTTP API、MCP Server** 四种接入方式，开箱即用地对接主流 AI Agent 与编排框架。

## 核心特性

- **多平台一键分发**：支持 **8 个视频平台**自动发布（抖音、快手、视频号、小红书、哔哩哔哩、百家号、头条号、番茄视频）、**3 个平台图文发布**（快手、视频号、头条微头条，快手/视频号支持搜索曲库配乐）以及**掘金文章发布**。
- **独立品牌与极简桌面 UI**：全新浅灰侧栏导航与卡片式极简主题（`om-theme`），`userData` 目录独立为 `OpenMedia`，与上游版数据完全隔离；支持 macOS `--background` 后台启动与命令行无感调用（`LSUIElement`，不进程序坞）。
- **改版账号数据大屏**：按账号主键存储并自动去重归并，展示粉丝/点赞/浏览总量及今日、近 7 天、近 30 天增量、按平台堆叠每日净增柱状图、数据解读与分组账号卡片；默认每 30 分钟检查一次，超过 6 小时未同步的账号自动采集。
- **同平台多账号并发与共用服务**：登录窗与任务队列均按账号分区（`persist:<accountKey><平台>`）独立管理，不同账号并发执行不互相阻塞；桌面端运行时，`cli publish` 自动通过 `POST /cli/publish` 复用同一进程服务，避免多进程争抢 Cookie 库。
- **发布稳定性与风控增强**：
  - 小红书支持**真实 Chrome 浏览器发布模式**（通过 `puppeteer-core` 驱动本机 Chrome，自动同步登录态）。
  - B 站默认人工智能分区、组件级标签增删（规避键盘模拟吞字）、提交前标题回读校验与封面弹窗重试。
  - 快手支持禁用下载终态校验、验证弹窗检测并停止无效重试（`noRetry`）。
  - 视频号支持商品 / 小程序短剧 / 原生剧集挂载、空白页自动重载与封面弹窗超时修复。
- **内置 AI 文案助手**：在「项目详情 → AI 设置」中配置任意 OpenAI 兼容接口（DeepSeek、通义千问、Kimi、OpenAI 等），在发布弹窗一键生成标题、简介与标签；API Key 经系统安全存储加密保存。

## 界面预览

> 以下截图均在完全隔离的演示环境中生成，所有账号名、数据与发布记录均为虚构示例，不包含任何真实个人或账号信息。

| 账号数据大屏 | 视频管理与发布记录 |
| :---: | :---: |
| ![账号数据大屏](./docs/screenshots/dashboard.png) | ![视频管理与发布记录](./docs/screenshots/video-manager.png) |

| 多平台发布弹窗 | 添加媒体账号（多账号分组） |
| :---: | :---: |
| ![多平台发布弹窗](./docs/screenshots/publish-modal.png) | ![添加媒体账号](./docs/screenshots/add-account.png) |

| 项目详情（HTTP API / MCP / CLI 文档） | AI 文案助手设置 |
| :---: | :---: |
| ![项目详情](./docs/screenshots/project-detail.png) | ![AI 设置](./docs/screenshots/ai-settings.png) |

## 支持平台与能力矩阵

| 平台 | 代码 / 别名 | 视频发布 | 图文发布（`--images`） | 数据统计 | 评论互动 | CLI 扫码登录 | 特色能力 / 备注 |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| 抖音 | `dy` / `douyin` | ✅ | — | ✅ | ✅ | ✅ | 终端二维码 / `--puppeteer-headless`；支持封面、合集、定时、GUI 商品挂载 |
| 快手 | `ks` / `kuaishou` | ✅ | ✅（含配乐） | ✅ | ✅ | 需 GUI 登录 | 支持 `--no-download` 禁下载校验、验证弹窗识别止损、合集、GUI 商品挂载 |
| 视频号 | `sph` / `weixin` | ✅ | ✅（含配乐） | ✅ | ✅ | ✅ | 终端二维码 / `--browser chrome`；支持短标题、商品 / 短剧 / 剧集挂载 |
| 小红书 | `xhs` / `xiaohongshu` | ✅ | — | ✅ | — | 需 GUI 登录 | 支持本机真实 Chrome 发布模式与草稿模式 |
| 哔哩哔哩 | `blbl` / `bilibili` | ✅ | — | ✅ | — | 需 GUI 登录 | 默认人工智能分区、标签组件直写、提交前标题回读校验 |
| 百家号 | `bjh` / `baijiahao` | ✅ | — | ✅ | — | 需 GUI 登录 | 支持自动上传与审核状态回查 |
| 头条号 | `tt` / `toutiao` | ✅ | ✅（微头条） | ✅ | — | 需 GUI 登录 | 图文以微头条形式发布并观察发布结果 |
| 番茄视频 | `fqsp` / `fanqie` / `fq` | ✅ | — | — | — | 需 GUI 登录 | 支持 GUI / CLI 自动发布与作品状态回查 |
| 掘金 | `juejin` | — | 文章发布 | — | — | 需 GUI 登录 | 通过 `cli publish-article` 或 MCP `publish_article` 发布 Markdown 文章 |

## 快速开始

### 1. 环境准备与本地运行

建议使用 **Node.js 20** 与 **Yarn**：

```bash
git clone https://github.com/EraAICode/OpenMedia.git
cd OpenMedia

# 安装依赖
yarn

# 启动开发环境（渲染层监听 9080 端口，主进程自动启动内置 30088 API 服务）
yarn dev
```

### 2. 打包桌面安装包

```bash
# macOS (x64 + arm64) / 也可单独 build:mac:arm64 或 build:mac:x64
yarn build:mac

# Windows (NSIS x64)
yarn build

# Linux (x64 + arm64)
yarn build:linux
```

#### macOS 首次使用提示

1. **未签名拦截**：将 `OpenMedia.app` 拖入 `/Applications` 后，若提示“已损坏，无法打开”，在终端执行一次：
   ```bash
   xattr -dr com.apple.quarantine /Applications/OpenMedia.app
   ```
2. **注册命令行软链**（可选，便于全局调用）：
   ```bash
   sudo ln -sf /Applications/OpenMedia.app/Contents/MacOS/OpenMedia /usr/local/bin/openmedia
   ```
3. **后台静默启动**（不弹窗、不显示程序坞图标，适合搭配 HTTP API / CLI 长期驻留）：
   ```bash
   open -a /Applications/OpenMedia.app --args --background
   ```

### 3. 图形界面（GUI）使用流程

1. **添加账号**：点击左侧「`+ 添加媒体账号`」，选择或新建分组，填写账号名称与平台。同一分组可添加多个同平台账号，跨分组保持同名可自动共享登录态。
2. **登录平台**：进入「媒体平台管理」完成各平台登录；小红书可在账号「发布设置」中开启「使用真实浏览器」。
3. **发布内容**：在「视频管理」点击「选择视频发布」「目录发布」或「发布文章」，也可直接将视频文件拖入窗口；支持自定义封面、创作声明、合集、定时发布与草稿箱。
4. **AI 辅助文案**（可选）：在「项目详情 → AI 设置」填入 OpenAI 兼容接口地址、模型与 API Key，即可在发布弹窗内一键生成标题、简介与标签。
5. **数据复盘**：回到「账号数据」，大屏会自动汇总多平台粉丝、点赞与浏览增量，也可点击「同步全部数据」手动刷新。

---

## 命令行（CLI）使用指南

在任意启动参数中加入 `cli` 即可进入无 GUI 模式（开发环境建议显式清空 `ELECTRON_RUN_AS_NODE`）。完整参数见 [docs/cli.md](./docs/cli.md)。

| 子命令 | 支持平台 | 说明 |
| --- | --- | --- |
| `cli login` | `dy` / `sph` | 终端二维码扫码登录（视频号支持 `--browser chrome` 回退） |
| `cli publish` | 8 个视频平台 / 3 个图文平台 | 发布本地视频、远程 `http(s)` URL 或图文（`--images`） |
| `cli publish-article` | `juejin` | 发布掘金文章（`--content` 或 `--file`） |
| `cli accounts` | 全平台 | 列出本机账号并实时检测 Cookie 登录态（支持 `--json`） |
| `cli history` | 全平台 | 读取本机发布历史记录（支持平台 / 状态 / `--days` / `--json`） |
| `cli stats` | 7 个统计平台 | 读取账号粉丝与互动数据快照 |
| `cli stats-sync` | 7 个统计平台 | 主动采集账号最新数据并写入快照 |
| `cli stats-work` | 7 个统计平台 | 按完整标题查询单个作品的数据 |
| `cli comments` | `dy` / `ks` / `sph` | 只读拉取已发布作品评论列表 |
| `cli comments-reply` | `dy` / `ks` / `sph` | 回复评论（默认 `dry-run` 预检，`--execute` 真发） |

> **桌面端共用服务**：当桌面端 `OpenMedia` 正在运行时，`cli publish` 会自动通过 `POST http://127.0.0.1:30088/cli/publish` 将任务交给桌面端同一进程执行，共享登录态与任务队列；若桌面端未启动，则由 CLI 进程独立执行。设置环境变量 `MM_CLI_LOCAL=1` 可强制 CLI 本进程执行。

```bash
# 开发环境命令前缀示例：ELECTRON_RUN_AS_NODE= electron . cli ...
# 1. 登录抖音 / 视频号
openmedia cli login -p dy --phone 13800138000
openmedia cli login -p sph --phone 13800138000

# 2. 预检账号登录态 & 查看近 7 天发布历史（JSON 输出）
openmedia cli accounts --json
openmedia cli history --json --days 7

# 3. 发布视频（含简介、短标题、标签、封面、合集或定时）
openmedia cli publish -p sph --phone 13800138000 -f /path/to/video.mp4 \
  -t "视频标题" --description "视频简介" --short-title "视频短标题" \
  --tags "效率工具 自动化" --cover /path/to/cover.jpg --collection "合集名称"

# 4. 发布图文（快手/视频号支持 --music 歌名|歌手，视频号可加第三段搜索词 歌名|歌手|搜索词）
openmedia cli publish -p ks --phone 13800138000 \
  --images /path/to/images_dir -t "图文标题" --description "图文正文" --music "轻音乐|示例歌手"

# 5. 数据采集与单作品查询
openmedia cli stats-sync -p dy --phone 13800138000
openmedia cli stats -p dy --phone 13800138000
openmedia cli stats-work -p ks --phone 13800138000 --title "视频完整标题"

# 6. 评论读取与安全回复（先 dry-run，核准后再加 --execute）
openmedia cli comments -p ks --phone 13800138000
openmedia cli comments-reply -p ks --phone 13800138000 --file ./replies.json
openmedia cli comments-reply -p ks --phone 13800138000 --file ./replies.json --execute
```

---

## 内置 HTTP API

桌面端启动后，自动在本机回环地址 **`http://127.0.0.1:30088`**（端口见 `env/.env` 中 `BuiltInServerPort`）监听内置 Express 服务。完整说明见 [docs/http-api.md](./docs/http-api.md)。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | API 欢迎页 |
| `GET` | `/test` | 连通性测试 |
| `GET` | `/platforms` | 查询支持的全部平台列表与别名 |
| `GET` | `/creative-statements` | 查询各平台创作声明选项 |
| `POST` | `/changeData` | 读写本地 JSON 数据（账号树、发布历史等） |
| `POST` | `/publish` | 发布视频或图文到单平台 / 多平台（支持本地路径与远程 URL） |
| `POST` | `/cli/publish` | 供 CLI 在桌面端运行时转发复用同一发布服务 |
| `GET` | `/stats` | 读取账号数据快照（`?phone=<分组>&pt=<平台>`） |
| `POST` | `/stats/sync` | 主动采集账号最新数据并写入快照 |
| `GET` | `/stats/work` | 按完整标题查询单作品数据（`?phone&pt&title`） |

```bash
# 单平台发布示例
curl -X POST http://127.0.0.1:30088/publish \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "dy",
    "phone": "13800138000",
    "file": "/path/to/video.mp4",
    "title": "我的视频标题",
    "description": "视频简介",
    "tags": "效率工具 自动化"
  }'

# 多平台顺序发布示例（远程 URL 仅下载一次）
curl -X POST http://127.0.0.1:30088/publish \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "13800138000",
    "file": "https://example.com/video.mp4",
    "title": "我的视频标题",
    "description": "视频简介",
    "shortTitle": "6到16字短标题",
    "tags": "效率工具 自动化",
    "platforms": ["dy", "sph", "ks"]
  }'
```

---

## AI Agent 接入方法

OpenMedia 专为 AI Agent 与自动化编排设计，提供 **MCP Server、CLI + Skills、HTTP API 与生态插件** 四路接入方式，并共用同一套登录态与任务队列：

![OpenMedia AI Agent 调用流程示意图](./docs/screenshots/ai-agent-flow.png)

### 方式一：MCP Server 原生接入（推荐）

仓库内置 `mcp/` 子包（基于 `@modelcontextprotocol/sdk`，stdio transport），支持 **Claude Desktop、Cursor、Cline、Antigravity** 等原生 MCP 客户端。详见 [docs/mcp.md](./docs/mcp.md)。

**1. 构建 MCP Server**

```bash
cd mcp && npm install && npm run build
```

**2. 自动探测顺序**

MCP Server 会按以下顺序自动定位可执行文件：环境变量 `MATRIXMEDIA_BIN` → `PATH` 中的 `matrixmedia` → 默认安装位置（macOS 优先探测 `/Applications/OpenMedia.app/Contents/MacOS/OpenMedia`）→ `MATRIXMEDIA_DIR` 指向的源码目录（开发模式）。

**3. 客户端配置示例**

- Claude Desktop：`~/Library/Application Support/Claude/claude_desktop_config.json`
- Cursor / Cline：`.cursor/mcp.json` 或全局 MCP 配置

```json
{
  "mcpServers": {
    "openmedia": {
      "command": "node",
      "args": ["/path/to/OpenMedia/mcp/dist/index.js"],
      "env": {
        "MATRIXMEDIA_DIR": "/path/to/OpenMedia"
      }
    }
  }
}
```

**4. 已暴露的 10 个 MCP Tool**

| Tool | 说明 |
| --- | --- |
| `list_accounts` | 列出本机已登录账号，支持按平台过滤 |
| `list_history` | 查询本机发布历史记录，支持按平台 / 状态 / 天数过滤 |
| `publish_video` | 发布视频到指定平台（异步长任务支持返回 `jobId`，最长 35 分钟，支持定时发布） |
| `publish_article` | 发布掘金文章（需已登录掘金账号） |
| `get_publish_status` | 查询 `publish_video` / `publish_article` 异步任务进度与最终回执 |
| `get_account_stats` | 读取账号粉丝与互动数据快照 |
| `sync_account_stats` | 主动采集账号最新数据并写入快照 |
| `get_work_stats` | 按完整标题查询单个视频的数据快照 |
| `list_comments` | 只读拉取已发布作品评论列表（抖音 / 快手 / 视频号） |
| `reply_comment` | 回复评论（默认 dry-run，显式传入 `confirm=true` 才真发） |

> 提示：设置环境变量 `MM_MCP_COMMENTS_ONLY=1` 可启动仅暴露 `list_comments` 与 `reply_comment` 的评论专用实例。所有平台请先在桌面端 GUI 完成登录再通过 MCP 调用。

### 方式二：CLI + Agent Skills（框架无关）

适用于 **Claude Code、OpenAI Codex、OpenClaw、Hermes Agent** 以及任何支持执行 Shell 命令与读取退出码的编排器：

| 约定项 | 内容 |
| --- | --- |
| CLI 入口 | argv 含子串 `cli` 即进入无头流程（如 `openmedia cli publish ...`） |
| 退出码 | `0` 成功 / `1` 异常 / `2` 参数错误 / `3` 业务失败（未登录、上传失败等） |
| 结构化输出 | `cli accounts --json`、`cli history --json` 输出稳定 JSON |
| 内置 Skill | 参见 [`CLI_SKILLS.md`](./CLI_SKILLS.md) 与 [`skills/matrixmedia-cli-publish/`](./skills/matrixmedia-cli-publish) |

### 方式三：HTTP API（工作流平台）

适用于 **Dify、n8n、LangChain、自研 Python / Node 服务**。只需保持桌面端运行（可配合 macOS `--background` 静默驻留），通过 `http://127.0.0.1:30088` 调用 `/platforms`、`/publish`、`/stats` 等接口即可。

### 方式四：现成生态插件

- **DeepSeek Harness（DSH）**：参见 [`dsh-plugin/`](./dsh-plugin) 与 [dsh-plugin/README.md](./dsh-plugin/README.md)。
- **WorkBuddy 技能 / 连接器 / 专家**：参见 [`workbuddy/`](./workbuddy) 与 [workbuddy/README.md](./workbuddy/README.md)（支持 `yarn pack:workbuddy` 打包）。

### AI 辅助开发规范

面向在本仓库内协作开发的 AI 编程 Agent，请先阅读 [`AGENTS.md`](./AGENTS.md)、[`CLAUDE.md`](./CLAUDE.md)（中文提交规范）以及 [`.agent/README.md`](./.agent/README.md)（自动化 e2e 闭环验证流程）。

---

## 数据隐私与安全

- **本地存储**：所有账号分区 Cookie、发布记录、统计快照与失败截图均保存在本机独立 `OpenMedia` 数据目录，不会上传至任何第三方服务器。
- **密钥加密**：内置 AI 文案助手的 API Key 优先通过系统安全存储加密（macOS 钥匙串 / Windows DPAPI / Linux libsecret）。
- **匿名启动统计开关**：可在「项目详情 → 隐私设置」中一键关闭，或通过环境变量 `MATRIXMEDIA_DISABLE_TELEMETRY=1` 强制禁用。
- **回环绑定**：内置 HTTP 服务仅绑定 `127.0.0.1`，不向局域网暴露，并包含本地请求令牌守卫（`X-Matrix-Token`）。

---

## 开源致谢（Acknowledgments）

OpenMedia 的诞生离不开以下优秀开源项目与社区的贡献，谨此致以诚挚谢意：

- **核心上游项目**：**[MatrixMedia（矩媒）](https://github.com/hanliang97/MatrixMedia)**（作者 [@hanliang97](https://github.com/hanliang97)，协议 [GPL-2.0-only](https://github.com/hanliang97/MatrixMedia/blob/main/LICENSE)）——OpenMedia 基于 MatrixMedia v0.15.0 二次开发与持续演进，感谢原作者及所有贡献者打下的扎实基础。
- **桌面端与前端框架**：
  - [electron-vue](https://github.com/SimulatedGREG/electron-vue) — Electron + Vue 构建脚手架
  - [vue-element-admin](https://github.com/PanJiaChen/vue-element-admin) — 后台管理界面架构参考
  - [Element UI](https://github.com/ElemeFE/element) — Vue 2 桌面组件库
- **浏览器自动化引擎**：
  - [puppeteer-in-electron](https://github.com/TrevorSundberg/puppeteer-in-electron) — 在 Electron 窗口中驱动 Puppeteer
  - [puppeteer-extra](https://github.com/berstend/puppeteer-extra) — 可扩展的 Puppeteer 插件框架
- **AI 与 MCP 协议生态**：
  - [Model Context Protocol TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) — MCP Server 协议实现
  - [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) — 仓库内 `skills/ui-ux-pro-max` 参考来源
  - [OpenClaw](https://github.com/openclaw/openclaw) & [Hermes Agent](https://github.com/NousResearch/hermes-agent) — CLI 外部命令集成范式参考
  - [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) & [dsh-plugin-kuaizi-atom](https://github.com/hanliang97/dsh-plugin-kuaizi-atom) — DSH 插件架构参考
  - [WorkBuddy](https://open.workbuddy.cn/docs/skill) — 技能 / 连接器 / 专家打包规范参考

---

## 开源协议与使用声明

本项目遵循 **[GPL-2.0-only](./LICENSE)** 开源协议，欢迎通过 Issue / PR 参与共建。

1. 本项目仅用于合法合规的内容管理、学习与效率提升场景，请严格遵守各平台服务协议及当地法律法规。
2. 请勿将本项目用于恶意营销、侵权搬运、批量作弊或刷量等违规用途，相关风险与责任由使用者自行承担。
3. 请妥善保管本机账号 Cookie、素材文件与 AI API Key，切勿将包含个人凭据的目录或日志文件提交至公开仓库。
4. 各平台页面结构与风控规则会不定期调整，如遇弹窗验证或上传失败，请以平台当前页面规则及人工核对结果为准。
