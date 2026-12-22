<!-- openclaw-integrable: id=openmedia-cli version=1 platform=electron argv-marker=cli -->

<p align="center">
  <img src="./lib/icons/icon.png" alt="OpenMedia Logo" width="116" />
</p>

<h1 align="center">OpenMedia</h1>

<p align="center">
  <strong>AI-Native 多平台自媒体矩阵执行层 — 能让 AI 做的，全都交给 AI</strong><br />
  为 MCP 客户端 · 编程 Agent · 工作流平台打造的本地优先（Local-First）发布、数据与评论工具箱
</p>

<p align="center">
  <img src="./src/renderer/layout/components/Sidebar/ptcion/dy.png" alt="抖音" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/ks.png" alt="快手" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/sph.png" alt="视频号" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/xhs.png" alt="小红书" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/blbl.jpeg" alt="哔哩哔哩" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/bjh.png" alt="百家号" width="30" />&nbsp;&nbsp;
  <img src="./src/renderer/layout/components/Sidebar/ptcion/tt.png" alt="头条号" width="30" />
</p>

<p align="center">
  <a href="./LICENSE"><img alt="License: GPL-2.0-only" src="https://img.shields.io/badge/license-GPL--2.0--only-blue.svg" /></a>
  <img alt="AI Native" src="https://img.shields.io/badge/AI--Native-MCP%20%7C%20CLI%20%7C%20HTTP-0d0d0d.svg" />
  <img alt="MCP Tools" src="https://img.shields.io/badge/MCP-10%20Tools-1d4ed8.svg" />
  <img alt="Node.js 20" src="https://img.shields.io/badge/node-20-339933.svg" />
</p>

---

**OpenMedia** 的设计出发点很简单：**重复的跨平台发布、登录态体检、数据采集与评论草拟，都不应该让人点鼠标完成。** 它把 8 个视频平台、3 个图文配乐平台、掘金文章、7 平台数据统计与 3 平台评论互动，统一封装成 **MCP Server、CLI + Skills、HTTP API 与生态插件**，让你只管登录账号与审核关键结果，其余全部交给 AI Agent 端到端执行。

| 人只做 2 件事 | AI Agent 自动执行 |
| --- | --- |
| ① 首次扫码登录各平台账号（Cookie 仅存本机） | 跨平台视频 / 图文配乐 / Markdown 文章发布 |
| ② 审核关键发布与评论回复（默认 `dry-run` 预检） | 账号登录态巡检（`accounts`）与异常失败截图 |
| | 定时数据采集、7/30 天增量对比与复盘建议 |
| | 评论拉取、筛选高价值提问与草拟回复 |
| | 调用内置 OpenAI 兼容模型生成标题 / 简介 / 标签 |

---

## AI Agent 适配全解（核心）

![OpenMedia AI-Native 调用流程架构](./docs/screenshots/ai-agent-flow.png)

### 一句话让 AI 干活（实战 Prompt）

接好任意 MCP 客户端或 CLI Skill 后，直接把下面指令发给你的 AI：

- **一键多平台分发**：
  > 「先检查我所有已登录账号，把 `/path/to/video.mp4` 同步发到抖音、视频号、快手和 B 站，标题按各平台风格微调，标签最多 4 个，发完汇总每条状态。」
- **自动数据复盘**：
  > 「同步我全部账号的最新数据，对比最近 7 天的粉丝、点赞和播放增量，按平台排序并给出 3 条可执行的下周选题建议。」
- **评论安全巡检**：
  > 「拉取抖音和快手最近作品的未回复评论，筛选出高价值提问并拟好回复，先用 dry-run 模式列出预览清单，等我确认后再真正发送。」
- **图文配乐发布**：
  > 「把 `/path/to/images_dir` 里的图片按顺序发到快手和视频号图文，帮我写好标题和正文，并从平台曲库匹配一首轻快的背景音乐。」

---

### 方式一：MCP Server 原生接入（推荐）

适用：**Claude Desktop、Cursor、Cline、Antigravity** 等原生支持 Model Context Protocol 的客户端。详见 [docs/mcp.md](./docs/mcp.md)。

**1. 构建 MCP Server**

```bash
cd mcp && npm install && npm run build
```

**2. 客户端配置**（`claude_desktop_config.json` 或 `.cursor/mcp.json`）

```json
{
  "mcpServers": {
    "openmedia": {
      "command": "node",
      "args": ["/path/to/OpenMedia/mcp/dist/index.js"],
      "env": {
        "OPENMEDIA_DIR": "/path/to/OpenMedia"
      }
    }
  }
}
```

> 自动探测顺序：`OPENMEDIA_BIN` → `PATH` 中的 `openmedia` → 系统默认安装路径（macOS `/Applications/OpenMedia.app/Contents/MacOS/OpenMedia`）→ `OPENMEDIA_DIR` 源码开发目录。（同时向后兼容旧环境变量名。）

**3. 已暴露的 10 个标准 MCP Tool**

| Tool | 能力 | 典型 Agent 角色 |
| --- | --- | --- |
| `list_accounts` | 列出本机已登录账号，支持按平台过滤 | 发布前预检 |
| `list_history` | 查询本机发布历史记录（按平台 / 状态 / 天数） | 结果核对与查重 |
| `publish_video` | 发布视频到指定平台（长任务返回 `jobId`，支持草稿/定时/链接挂载） | 核心分发执行 |
| `publish_article` | 发布掘金 Markdown 文章 | 图文专栏分发 |
| `get_publish_status` | 轮询异步发布任务进度与最终回执 | 长任务闭环确认 |
| `get_account_stats` | 读取账号粉丝与互动数据快照 | 数据复盘分析 |
| `sync_account_stats` | 主动采集账号最新数据并落库 | 刷新最新指标 |
| `get_work_stats` | 按完整标题查询单个作品数据 | 单条爆款复盘 |
| `list_comments` | 只读拉取已发布作品评论列表（抖音 / 快手 / 视频号） | 评论运营巡检 |
| `reply_comment` | 回复评论（默认 dry-run，`confirm=true` 才真发） | 安全人机协同 |

> 设 `OPENMEDIA_MCP_COMMENTS_ONLY=1` 可启动仅暴露评论 2 个 Tool 的专用实例。

---

### 方式二：CLI + Agent Skills（框架无关）

适用：**Claude Code、OpenAI Codex、OpenClaw、Hermes Agent** 以及任何支持 Shell 命令 + 退出码的编排器。详见 [docs/cli.md](./docs/cli.md) 与 [CLI_SKILLS.md](./CLI_SKILLS.md)。

| 约定项 | 内容 |
| --- | --- |
| 进入 CLI 模式 | 参数含子串 `cli` 即无头运行（如 `openmedia cli publish ...`） |
| 统一退出码 | `0` 成功 / `1` 异常 / `2` 参数错误 / `3` 业务失败 / `4` 链接失败转存草稿 |
| 机器可读输出 | `cli accounts --json`、`cli history --json` 输出稳定 JSON |
| 内置 Agent Skill | [`skills/openmedia-cli-publish/`](./skills/openmedia-cli-publish) |
| 共用发布服务 | 桌面端运行时，`cli publish` 自动经 `POST /cli/publish` 复用同一服务与队列（`MM_CLI_LOCAL=1` 强制本进程） |

```bash
# 1. 预检登录态 & 查近 7 天记录
openmedia cli accounts --json
openmedia cli history --json --days 7

# 2. 发布视频（封面 / 合集 / 定时 / 草稿）
openmedia cli publish -p sph --phone 13800138000 -f /path/to/video.mp4 \
  -t "视频标题" --description "视频简介" --short-title "视频短标题" \
  --tags "效率工具 自动化" --cover /path/to/cover.jpg --collection "合集名称"

# 3. 发布图文（快手/视频号支持 --music 歌名|歌手，视频号支持第三段搜索词）
openmedia cli publish -p ks --phone 13800138000 \
  --images /path/to/images_dir -t "图文标题" --description "图文正文" --music "轻音乐|示例歌手"

# 4. 数据采集 & 安全评论回复（先 dry-run，核准后再 --execute）
openmedia cli stats-sync -p dy --phone 13800138000
openmedia cli comments -p ks --phone 13800138000
openmedia cli comments-reply -p ks --phone 13800138000 --file ./replies.json --execute
```

---

### 方式三：内置 HTTP API（工作流平台）

适用：**Dify、n8n、LangChain、自研 Python / Node 服务**。桌面端启动后自动监听 **`http://127.0.0.1:30088`**（可配合 macOS `--background` 静默驻留）。完整说明见 [docs/http-api.md](./docs/http-api.md)。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` · `/test` | 欢迎页与连通性探测（`{"success":true,"message":"ok"}`） |
| `GET` | `/platforms` · `/creative-statements` | 支持的平台别名与创作声明选项 |
| `POST` | `/publish` | 单平台 / 多平台发布视频或图文（支持本地路径与远程 URL） |
| `POST` | `/cli/publish` | 供 CLI 在桌面端运行时复用同一进程与按账号并发队列 |
| `POST` | `/changeData` | 读写本地 JSON 数据（账号树、发布历史等） |
| `GET` / `POST` | `/stats` · `/stats/sync` · `/stats/work` | 读取快照、主动采集与单作品查询 |

```bash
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

### 方式四：现成生态插件

- **DeepSeek Harness（DSH）**：[`dsh-plugin/`](./dsh-plugin)（参见 [dsh-plugin/README.md](./dsh-plugin/README.md)）
- **WorkBuddy 技能 / 连接器 / 专家**：[`workbuddy/`](./workbuddy)（支持 `yarn pack:workbuddy` 打包）
- **AI 协作开发规范**：仓库内置 [`AGENTS.md`](./AGENTS.md)、[`CLAUDE.md`](./CLAUDE.md) 与 [`.agent/README.md`](./.agent/README.md)（自动化 e2e 闭环验证）。

---

## 软件界面预览

> 以下截图均在完全隔离的演示环境中生成，所有账号名、数据与发布记录均为虚构示例，不包含任何真实个人或账号信息。

### AI-Native 首页：AI 工作台
默认打开即展示实时 Agent 服务状态、人机分工、一键复制 MCP / CLI / HTTP 接入配置及高频 AI 指令模板：

![OpenMedia AI-Native 首页](./docs/screenshots/home-ai-native.png)

### 业务管理与数据视图

| 账号数据大屏 | 视频管理与发布记录 |
| :---: | :---: |
| ![账号数据大屏](./docs/screenshots/dashboard.png) | ![视频管理与发布记录](./docs/screenshots/video-manager.png) |

| 多平台发布弹窗（含 AI 文案生成） | 添加媒体账号（多账号分组） |
| :---: | :---: |
| ![多平台发布弹窗](./docs/screenshots/publish-modal.png) | ![添加媒体账号](./docs/screenshots/add-account.png) |

| 项目详情（OpenMedia 接入与二开文档） | AI 文案助手设置 |
| :---: | :---: |
| ![项目详情](./docs/screenshots/project-detail.png) | ![AI 设置](./docs/screenshots/ai-settings.png) |

---

## 支持平台与能力矩阵

| 平台 | 代码 / 别名 | 视频发布 | 图文发布（`--images`） | 数据统计 | 评论互动 | CLI 登录 | 特色能力 |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| 抖音 | `dy` / `douyin` | ✅ | — | ✅ | ✅ | ✅ | 终端二维码 / `--puppeteer-headless`、封面、合集、定时、商品挂载 |
| 快手 | `ks` / `kuaishou` | ✅ | ✅（含配乐） | ✅ | ✅ | 需 GUI | `--no-download` 禁下载校验、验证弹窗识别止损、合集 |
| 视频号 | `sph` / `weixin` | ✅ | ✅（含配乐） | ✅ | ✅ | ✅ | 终端二维码 / `--browser chrome`、短标题、商品/短剧/剧集挂载 |
| 小红书 | `xhs` / `xiaohongshu` | ✅ | — | ✅ | — | 需 GUI | 支持本机真实 Chrome 浏览器发布模式与草稿模式 |
| 哔哩哔哩 | `blbl` / `bilibili` | ✅ | — | ✅ | — | 需 GUI | 默认人工智能分区、组件级标签增删、提交前标题回读 |
| 百家号 | `bjh` / `baijiahao` | ✅ | — | ✅ | — | 需 GUI | 自动上传与审核状态回查 |
| 头条号 | `tt` / `toutiao` | ✅ | ✅（微头条） | ✅ | — | 需 GUI | 图文以微头条形式发布并观察结果 |
| 番茄视频 | `fqsp` / `fanqie` / `fq` | ✅ | — | — | — | 需 GUI | 自动发布与审核状态回查 |
| 掘金 | `juejin` | — | 文章发布 | — | — | 需 GUI | `cli publish-article` / MCP `publish_article` |

---

## 快速开始

### 本地运行与打包（Node.js 20）

```bash
git clone https://github.com/EraAICode/OpenMedia.git
cd OpenMedia

# 安装依赖并启动开发环境（渲染层 9080，内置 API 30088）
yarn
yarn dev

# 打包桌面安装包
yarn build:mac:arm64   # macOS Apple Silicon (或 yarn build:mac)
yarn build             # Windows NSIS x64
yarn build:linux       # Linux x64 / arm64
```

### macOS 常用配置

```bash
# 首次打开若遇未签名拦截
xattr -dr com.apple.quarantine /Applications/OpenMedia.app

# 注册全局命令行入口 openmedia
sudo ln -sf /Applications/OpenMedia.app/Contents/MacOS/OpenMedia /usr/local/bin/openmedia

# 后台静默启动（不弹窗、不进程序坞，适合作为常驻 Agent 服务）
open -a /Applications/OpenMedia.app --args --background
```

---

## 数据隐私与安全

- **本地优先**：账号分区 Cookie、发布记录、统计快照与失败截图均保存在本机独立 `OpenMedia` 目录（首次启动自动从旧目录非破坏性迁移，零数据丢失），不会上传至任何第三方服务器。
- **密钥加密**：内置 AI 文案助手的 API Key 经系统安全存储加密保存（macOS 钥匙串 / Windows DPAPI / Linux libsecret）。
- **请求守卫**：内置 HTTP 服务仅绑定 `127.0.0.1`，并附带随机访问令牌守卫（`X-OpenMedia-Token`）。
- **匿名统计开关**：可在「项目详情 → 隐私设置」一键关闭，或通过环境变量 `OPENMEDIA_DISABLE_TELEMETRY=1` 禁用。

---

## 开源致谢（Acknowledgments）

OpenMedia 基于以下优秀开源项目与社区成果构建，衷心感谢原作者与所有贡献者：

- **核心上游项目**：**[MatrixMedia（矩媒）](https://github.com/hanliang97/MatrixMedia)**（作者 [@hanliang97](https://github.com/hanliang97)，[GPL-2.0-only](https://github.com/hanliang97/MatrixMedia/blob/main/LICENSE)）——OpenMedia 基于其 v0.15.0 深度二次开发与演进。
- **桌面与前端架构**：[electron-vue](https://github.com/SimulatedGREG/electron-vue)、[vue-element-admin](https://github.com/PanJiaChen/vue-element-admin)、[Element UI](https://github.com/ElemeFE/element)。
- **浏览器自动化**：[puppeteer-in-electron](https://github.com/TrevorSundberg/puppeteer-in-electron)、[puppeteer-extra](https://github.com/berstend/puppeteer-extra)。
- **AI 与 MCP 生态**：[Model Context Protocol TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)、[ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)、[OpenClaw](https://github.com/openclaw/openclaw)、[Hermes Agent](https://github.com/NousResearch/hermes-agent)、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[dsh-plugin-kuaizi-atom](https://github.com/hanliang97/dsh-plugin-kuaizi-atom)、[WorkBuddy](https://open.workbuddy.cn/docs/skill)。

---

## 开源协议与使用声明

本项目遵循 **[GPL-2.0-only](./LICENSE)** 开源协议，欢迎通过 Issue / PR 参与共建。

1. 本项目仅用于合法合规的内容管理、学习与效率提升场景，请严格遵守各平台服务协议及当地法律法规。
2. 请勿将本项目用于恶意营销、侵权搬运、批量作弊或刷量等违规用途，相关风险与责任由使用者自行承担。
3. 请妥善保管本机账号 Cookie、素材文件与 AI API Key，切勿将包含个人凭据的目录或日志文件提交至公开仓库。
4. 各平台页面结构与风控规则会不定期调整，如遇弹窗验证或上传失败，请以平台当前页面规则及人工核对结果为准。
