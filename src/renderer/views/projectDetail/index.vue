<template>
  <div class="page-shell project-detail">
    <div class="om-page-head">
      <div>
        <h1 class="page-title">项目详情</h1>
        <p class="page-desc">
          OpenMedia v{{ appVersion }} — 开源、本地优先的多平台自媒体矩阵发布与数据管理工具（GUI · CLI · HTTP · MCP）
        </p>
      </div>
      <div class="head-links">
        <el-button size="small" @click="openGitHubIssues">反馈问题</el-button>
        <el-button type="primary" size="small" @click="openGitHubRepo">GitHub 仓库</el-button>
      </div>
    </div>

    <div class="tab-toggle">
      <el-button
        :type="activeTab === 'docs' ? 'primary' : ''"
        @click="activeTab = 'docs'"
        >项目概览与接入</el-button
      >
      <el-button
        :type="activeTab === 'dev' ? 'primary' : ''"
        @click="activeTab = 'dev'"
        >二次开发指南</el-button
      >
      <el-button
        :type="activeTab === 'ai' ? 'primary' : ''"
        @click="activeTab = 'ai'"
        >AI 设置</el-button
      >
    </div>

    <!-- Tab: AI 设置 -->
    <div v-if="activeTab === 'ai'">
      <ai-settings-card />
    </div>

    <!-- Tab: 项目概览与接入 -->
    <div v-if="activeTab === 'docs'">
      <!-- 关于 OpenMedia -->
      <el-card class="section-card om-about-card" shadow="never">
        <div class="about-head">
          <div class="about-brand">
            <img src="@/assets/icon.png" alt="OpenMedia" class="about-logo" />
            <div>
              <div class="about-title-row">
                <span class="about-title">OpenMedia</span>
                <span class="om-pill">v{{ appVersion }}</span>
                <span class="om-pill">GPL-2.0-only</span>
              </div>
              <div class="about-repo">
                开源仓库：<code>https://github.com/EraAICode/OpenMedia</code>
              </div>
            </div>
          </div>
          <el-button size="mini" @click="openGitHubRepo">访问仓库</el-button>
        </div>

        <ul class="overview-list about-features">
          <li>
            <strong>多平台分发</strong>：8 个视频平台自动发布、3 个平台图文发布（快手 / 视频号支持平台曲库配乐）与掘金文章发布
          </li>
          <li>
            <strong>数据大屏与自动同步</strong>：按账号主键汇总粉丝 / 点赞 / 浏览增量与每日堆叠净增柱状图，超过 6 小时未同步自动采集
          </li>
          <li>
            <strong>多账号并发与共用服务</strong>：登录窗与队列按账号分区独立隔离；桌面端运行时 <code>cli publish</code> 自动经 <code>POST /cli/publish</code> 复用同一服务
          </li>
          <li>
            <strong>稳定与风控增强</strong>：小红书真实 Chrome 发布模式、B 站组件级标签与标题回读、快手验证弹窗识别止损、内置 OpenAI 兼容 AI 文案助手
          </li>
        </ul>

        <div class="about-ack">
          开源致谢：本项目基于
          <a href="javascript:void(0)" @click="openUpstreamRepo">MatrixMedia（v0.15.0）</a>
          深度二次开发与持续演进，遵循 GPL-2.0-only 协议；全部账号 Cookie 与发布数据均保存在本机独立 <code>OpenMedia</code> 目录。
        </div>
      </el-card>

      <!-- MCP 接入 -->
      <el-card class="section-card" shadow="never">
        <div slot="header" class="card-header">
          <span>MCP Server 接入（推荐）</span>
          <span class="card-sub">stdio · 10 个标准 Tool</span>
        </div>
        <p class="section-tip">
          构建内置 <code>mcp/</code> 子包后，可在 Claude Desktop、Cursor、Cline、Antigravity 等 MCP 客户端中直接调用 OpenMedia。MCP 通过 stdio 调起 CLI 子进程，不直接请求 HTTP；支持环境变量 <code>OPENMEDIA_DIR</code> 指定源码仓库（开发模式）或 <code>OPENMEDIA_BIN</code> 指定可执行文件。
        </p>
        <div class="code-block">
          <div class="code-label">构建</div>
          <pre class="code-pre">cd mcp && npm install && npm run build</pre>
        </div>
        <div class="code-block">
          <div class="code-label">客户端配置示例（.cursor/mcp.json 或 claude_desktop_config.json）</div>
          <pre class="code-pre">{{ mcpConfigExample }}</pre>
        </div>
        <el-table :data="mcpTools" border size="small" class="doc-table">
          <el-table-column prop="name" label="Tool" width="175" />
          <el-table-column prop="desc" label="说明" />
          <el-table-column prop="cli" label="底层 CLI" width="195" />
        </el-table>
        <p class="section-tip" style="margin-bottom: 0">
          提示：所有平台请先在桌面端 GUI 完成登录后再通过 MCP 调用；设置 <code>OPENMEDIA_MCP_COMMENTS_ONLY=1</code> 可启动仅暴露评论读写 2 个 Tool 的专用实例。
        </p>
      </el-card>

      <!-- CLI 接入 -->
      <el-card class="section-card" shadow="never">
        <div slot="header" class="card-header">
          <span>CLI 命令行</span>
          <span class="card-sub">10 个子命令 · 无头运行</span>
        </div>
        <p class="section-tip">
          启动参数含子串 <code>cli</code> 即进入无 GUI 流程。桌面端正在运行时，<code>cli publish</code> 会自动通过 <code>POST http://127.0.0.1:{{ httpPort }}/cli/publish</code> 交给桌面端同一发布服务执行，避免多进程争抢 Cookie 库（设置 <code>MM_CLI_LOCAL=1</code> 可强制本进程执行）。
        </p>
        <div class="code-block">
          <div class="code-label">入口</div>
          <pre class="code-pre">openmedia cli &lt;子命令&gt; [选项]
ELECTRON_RUN_AS_NODE= electron . cli &lt;子命令&gt; [选项]   # 开发环境</pre>
        </div>
        <el-table :data="cliCommands" border size="small" class="doc-table">
          <el-table-column prop="cmd" label="子命令" width="150" />
          <el-table-column prop="desc" label="说明" />
        </el-table>
        <div class="code-block">
          <div class="code-label">常用示例</div>
          <pre class="code-pre">{{ cliExamples }}</pre>
        </div>
        <el-table :data="exitCodes" border size="small" class="doc-table">
          <el-table-column prop="code" label="退出码" width="80" />
          <el-table-column prop="desc" label="含义" />
        </el-table>
      </el-card>

      <!-- HTTP API -->
      <el-card class="section-card" shadow="never">
        <div slot="header" class="card-header">
          <span>内置 HTTP API</span>
          <span class="card-sub">基础地址：http://127.0.0.1:{{ httpPort }}</span>
        </div>
        <p class="section-tip">
          桌面端启动后自动监听本机回环地址，与 GUI / CLI 共用登录态与发布记录。<code>POST /publish</code> 支持下方全部 <strong>{{ videoPlatforms.length }} 个视频平台</strong>；单平台传 <code>platform</code>，多平台传 <code>platforms</code> 数组（二者不可同时传）。
        </p>
        <el-table :data="httpRoutes" border size="small" class="doc-table">
          <el-table-column prop="method" label="方法" width="80" />
          <el-table-column prop="path" label="路径" width="175" />
          <el-table-column prop="desc" label="说明" />
        </el-table>
        <div class="code-label platform-table-label">
          支持的视频平台（platform / platforms 均可使用 code 或中文名）
        </div>
        <el-table :data="videoPlatforms" border size="small" class="doc-table">
          <el-table-column prop="code" label="推荐 code" width="100" />
          <el-table-column prop="name" label="平台" width="100" />
          <el-table-column prop="aliases" label="别名" width="190">
            <template slot-scope="scope">
              {{ scope.row.aliases.join(" / ") }}
            </template>
          </el-table-column>
          <el-table-column prop="status" label="自动化" />
        </el-table>
        <el-table :data="httpPublishParams" border size="small" class="doc-table">
          <el-table-column prop="field" label="字段" width="160" />
          <el-table-column prop="required" label="必填" width="80" />
          <el-table-column prop="desc" label="说明" />
        </el-table>
        <div class="code-block">
          <div class="code-label">单平台发布（platform）</div>
          <pre class="code-pre">{{ curlPublishExample }}</pre>
        </div>
        <div class="code-block">
          <div class="code-label">多平台发布（platforms 字符串数组）</div>
          <pre class="code-pre">{{ curlMultiPublishExample }}</pre>
        </div>
        <div class="code-block">
          <div class="code-label">多平台发布（platforms 对象数组，可覆盖各平台 phone）</div>
          <pre class="code-pre">{{ curlMultiPublishObjectExample }}</pre>
        </div>
      </el-card>

      <!-- 隐私设置（置底） -->
      <el-card class="section-card" shadow="never">
        <div slot="header" class="card-header"><span>隐私设置</span></div>
        <p class="section-tip">
          匿名启动统计会将启动时间、版本、操作系统、CPU 架构、语言和 GUI/CLI 启动方式发送到公开 GitHub Gist。统计事件不包含账号、Cookie、视频和发布记录；GitHub 仍可看到网络请求来源 IP。
        </p>
        <el-switch
          :value="telemetryEnabled"
          :disabled="telemetryBusy || telemetryEnforced || !telemetryLoaded"
          active-text="允许匿名启动统计"
          inactive-text="关闭匿名启动统计"
          @change="saveTelemetryPreference"
        />
        <p v-if="telemetryEnforced" class="section-tip" style="margin-top: 8px">
          环境变量已禁用统计，界面无法覆盖。
        </p>
        <p class="section-tip" style="margin-top: 8px; margin-bottom: 0">
          设置供 GUI 和 CLI 共用，下次启动生效。
        </p>
      </el-card>
    </div>
    <!-- /Tab: 项目概览与接入 -->

    <!-- Tab: 二次开发指南 -->
    <div v-if="activeTab === 'dev'" class="dev-guide-content">
      <el-card class="section-card" shadow="never">
        <div slot="header" class="card-header">
          <span>OpenMedia 二次开发指南 — 新平台接入</span>
          <el-button
            type="primary"
            size="mini"
            @click="openGitHubRepo"
            >前往 GitHub 仓库</el-button
          >
        </div>

        <div class="dev-section">
          <h3>第一步：环境准备</h3>
          <el-table :data="envRequirements" border size="small" class="doc-table">
            <el-table-column prop="name" label="工具" width="140" />
            <el-table-column prop="version" label="版本要求" width="130" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
          <div class="code-block">
            <div class="code-label">安装依赖并启动开发环境</div>
            <pre class="code-pre">yarn install && yarn dev</pre>
          </div>
        </div>

        <div class="dev-section">
          <h3>第二步：平台配置（2 个文件需同步修改）</h3>
          <el-table :data="configFiles" border size="small" class="doc-table">
            <el-table-column prop="file" label="文件路径" width="320" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
          <div class="code-block">
            <div class="code-label">在 configUrl.js / ptConfig.js 中新增平台配置示例</div>
            <pre class="code-pre">{{ configExample }}</pre>
          </div>
        </div>

        <div class="dev-section">
          <h3>第三步：视频与图文上传逻辑</h3>
          <p class="section-tip">
            在 <code>src/main/services/upLoad/</code> 下新建平台 JS 文件（如 <code>mypt.js</code>）实现 Puppeteer 自动化上传流程并在 <code>index.js</code> 中注册导出；如需图文发布（<code>--images</code>），参考同目录 <code>ksImages.js</code>、<code>sphImages.js</code>、<code>ttImages.js</code> 与 <code>imageMusic.js</code>。
          </p>
          <el-table :data="uploadFiles" border size="small" class="doc-table">
            <el-table-column prop="file" label="文件路径" width="320" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
          <div class="code-block">
            <div class="code-label">新建平台上传文件模板（mypt.js）</div>
            <pre class="code-pre">{{ uploadTemplate }}</pre>
          </div>
          <div class="code-block">
            <div class="code-label">在 upLoad/index.js 中注册</div>
            <pre class="code-pre">export { default as mypt } from "./mypt.js";</pre>
          </div>
        </div>

        <div class="dev-section">
          <h3>第四步：状态回查、数据统计与评论适配器</h3>
          <p class="section-tip">
            在 <code>src/main/services/zt/</code> 下新建同名文件实现发布状态查询；如需接入数据大屏与评论互动，分别在 <code>dataStats/adapters.js</code> 与 <code>comments/adapters.js</code> 中补充适配器。
          </p>
          <el-table :data="statusFiles" border size="small" class="doc-table">
            <el-table-column prop="file" label="文件路径" width="320" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
        </div>

        <div class="dev-section">
          <h3>第五步：平台图标与渲染层配置</h3>
          <el-table :data="rendererFiles" border size="small" class="doc-table">
            <el-table-column prop="file" label="文件路径" width="360" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
        </div>

        <div class="dev-section">
          <h3>第六步：CLI 与 MCP Server 接入</h3>
          <el-table :data="cliAndMcpFiles" border size="small" class="doc-table">
            <el-table-column prop="file" label="文件路径" width="360" />
            <el-table-column prop="desc" label="说明" />
          </el-table>
          <div class="code-block">
            <div class="code-label">构建 MCP Server</div>
            <pre class="code-pre">cd mcp && npm install && npm run build</pre>
          </div>
        </div>

        <div class="dev-section">
          <h3>完整文件清单汇总</h3>
          <el-table :data="allFiles" border size="small" class="doc-table">
            <el-table-column prop="step" label="步骤" width="80" />
            <el-table-column prop="file" label="文件路径" />
            <el-table-column prop="action" label="操作" width="80" />
          </el-table>
        </div>
      </el-card>
    </div>
    <!-- /Tab: 二次开发指南 -->
  </div>
</template>

<script>
import packageInfo from "../../../../package.json";
import { ipcRenderer } from "electron";
import { VIDEO_PUBLISH_PLATFORM_DOCS } from "../../../shared/publishPlatforms.js";
import AiSettingsCard from "@/components/ai/AiSettingsCard.vue";

export default {
  name: "ProjectDetail",
  components: { AiSettingsCard },
  data() {
    const videoPlatforms = VIDEO_PUBLISH_PLATFORM_DOCS.map((item) => ({
      code: item.code,
      name: item.name,
      aliases: item.aliases,
      status: item.automated ? "已自动化" : item.note || "待完善",
    }));
    return {
      appVersion: packageInfo.version,
      httpPort: 30088,
      activeTab: ["docs", "dev", "ai"].includes(this.$route && this.$route.query.tab)
        ? this.$route.query.tab
        : "docs",
      telemetryEnabled: false,
      telemetryEnforced: false,
      telemetryBusy: false,
      telemetryLoaded: false,
      videoPlatforms,
      httpRoutes: [
        { method: "GET", path: "/", desc: "返回本地 API 欢迎页" },
        { method: "GET", path: "/test", desc: "服务连通性测试" },
        {
          method: "GET",
          path: "/platforms",
          desc: "返回 HTTP 支持的全部视频平台列表与别名（JSON）",
        },
        {
          method: "GET",
          path: "/creative-statements",
          desc: "返回各平台支持的创作声明选项",
        },
        {
          method: "POST",
          path: "/changeData",
          desc: "读写本地 JSON 数据（账号树、发布历史 pushData 等）；body: { fileName, type, item }",
        },
        {
          method: "POST",
          path: "/publish",
          desc: "发布视频或图文到单平台 / 多平台；单平台传 platform，多平台传 platforms 数组",
        },
        {
          method: "POST",
          path: "/cli/publish",
          desc: "供 CLI 在桌面端运行时转发复用同一发布服务执行任务",
        },
        {
          method: "GET",
          path: "/stats",
          desc: "读账号粉丝数据快照：?phone=<分组>&pt=<平台>（支持短码 dy/sph/blbl/bjh/tt/ks/xhs）",
        },
        {
          method: "POST",
          path: "/stats/sync",
          desc: '主动采集账号最新数据并写入快照；body: {"phone":"示例分组","pt":"blbl"}',
        },
        {
          method: "GET",
          path: "/stats/work",
          desc: "按完整标题查单个作品数据（含发布时间）：?phone=<分组>&pt=<平台>&title=<标题>",
        },
      ],
      httpPublishParams: [
        {
          field: "platform",
          required: "单平台",
          desc: "任一下表平台 code 或中文名，如 xhs / 小红书（与 platforms 二选一）",
        },
        {
          field: "platforms",
          required: "多平台",
          desc: '平台数组，如 ["dy","sph","ks"] 或对象数组 [{ "platform": "dy", "phone": "138..." }]',
        },
        {
          field: "file",
          required: "与 images 二选一",
          desc: "本地视频绝对路径，或 http(s) 远程视频 URL",
        },
        {
          field: "images",
          required: "与 file 二选一",
          desc: "图文发布图片目录或路径列表（支持快手、视频号、头条微头条）",
        },
        {
          field: "music",
          required: "否",
          desc: "图文背景音乐，格式「歌名|歌手」（视频号支持第三段搜索词「歌名|歌手|搜索词」，快手/视频号生效）",
        },
        { field: "title", required: "是", desc: "视频或图文标题" },
        {
          field: "description",
          required: "否",
          desc: "简介或正文；抖音 / 快手 / 视频号会与标签拼接，小红书写正文，B 站写简介控件",
        },
        {
          field: "shortTitle",
          required: "否",
          desc: "仅视频号短标题，建议 6～16 字",
        },
        {
          field: "cover",
          required: "否",
          desc: "自定义封面路径（竖图 3:4 最佳；抖音 / 快手 / 视频号生效）",
        },
        {
          field: "collection",
          required: "否",
          desc: "合集名称（别名 mix；抖音/快手/视频号/头条生效，需先在平台建好同名合集）",
        },
        {
          field: "dyAutoChapter",
          required: "否",
          desc: "抖音专用：自动点击「视频章节 → 智能生成」（短视频不支持时自动跳过）",
        },
        {
          field: "dyHotspot",
          required: "否",
          desc: "抖音专用：关联热点词，多词用逗号分隔，未命中自动跳过",
        },
        {
          field: "blblTopic",
          required: "否",
          desc: "B 站专用：参与话题词，多词用逗号分隔，优先页内推荐、其次弹窗精准搜索",
        },
        {
          field: "blblZone",
          required: "否",
          desc: "B 站专用：分区名称覆盖（如 人工智能 / 科技数码 / 知识）",
        },
        {
          field: "creativeStatement",
          required: "否",
          desc: "创作声明（如 ai_generated / fiction / personal_opinion 等；支持 creativeStatements 按平台覆盖）",
        },
        {
          field: "phone",
          required: "二选一",
          desc: "账号分组 / 手机号标识；多平台时作为默认值，对象数组内可单独覆盖",
        },
        {
          field: "partition",
          required: "二选一",
          desc: "完整 session，如 persist:13800138000抖音",
        },
        { field: "tags", required: "否", desc: "标签，空格或逗号分隔（建议 ≤ 4 个）" },
        {
          field: "publishAt",
          required: "否",
          desc: "一次性定时发布 YYYY-MM-DD HH:mm:ss（多平台时需全部一致）",
        },
        {
          field: "draft",
          required: "否",
          desc: "true 时保存到草稿箱，不直接发布",
        },
        {
          field: "sphProductId / sphDramaId / sphSeriesId",
          required: "否",
          desc: "视频号挂载商品编号、小程序短剧名称或原生剧集名称",
        },
      ],
      mcpTools: [
        {
          name: "list_accounts",
          desc: "列出本机已登录账号，支持按平台过滤",
          cli: "cli accounts --json",
        },
        {
          name: "list_history",
          desc: "查询本机发布记录，支持按平台 / 状态 / 天数过滤",
          cli: "cli history --json",
        },
        {
          name: "publish_video",
          desc: "发布视频到指定平台（异步长任务返回 jobId，支持草稿、定时与视频号链接）",
          cli: "cli publish ...",
        },
        {
          name: "publish_article",
          desc: "发布掘金文章（需已登录掘金账号）",
          cli: "cli publish-article ...",
        },
        {
          name: "get_publish_status",
          desc: "查询 publish_video / publish_article 异步任务进度与最终回执",
          cli: "任务队列内存查询",
        },
        {
          name: "get_account_stats",
          desc: "读取账号粉丝与互动数据快照",
          cli: "cli stats ...",
        },
        {
          name: "sync_account_stats",
          desc: "主动采集账号最新数据并写入快照",
          cli: "cli stats-sync ...",
        },
        {
          name: "get_work_stats",
          desc: "按完整标题查询单个视频的发布数据（含发布时间）",
          cli: "cli stats-work ...",
        },
        {
          name: "list_comments",
          desc: "只读拉取已发布作品评论列表（抖音 / 快手 / 视频号）",
          cli: "cli comments ...",
        },
        {
          name: "reply_comment",
          desc: "回复评论（默认 dry-run，显式传入 confirm=true 才真发）",
          cli: "cli comments-reply ...",
        },
      ],
      cliCommands: [
        { cmd: "login", desc: "扫码登录，支持抖音、视频号（视频号支持 --browser chrome 回退）" },
        {
          cmd: "publish",
          desc: "发布视频（8 平台自动化）或图文（快手 / 视频号 / 头条微头条，--images / --music）",
        },
        {
          cmd: "publish-article",
          desc: "发布掘金文章，支持 --content 或 --file",
        },
        { cmd: "accounts", desc: "查看本机账号与 Cookie 登录态，--json 输出稳定 JSON" },
        { cmd: "history", desc: "查看发布历史记录，--json 输出稳定 JSON" },
        {
          cmd: "stats",
          desc: "读取账号粉丝与互动快照（7 平台）：-p <平台> --phone <分组>",
        },
        {
          cmd: "stats-sync",
          desc: "主动采集账号最新数据并写入快照：-p <平台> --phone <分组>",
        },
        {
          cmd: "stats-work",
          desc: "按完整标题查单个视频的数据：-p <平台> --phone <分组> --title <标题>",
        },
        {
          cmd: "comments",
          desc: "只读拉取已发布作品评论列表（抖音 / 快手 / 视频号）",
        },
        {
          cmd: "comments-reply",
          desc: "回复评论（默认 dry-run 预检，--execute 真发并写台账）",
        },
      ],
      exitCodes: [
        { code: "0", desc: "成功" },
        { code: "1", desc: "未捕获异常" },
        { code: "2", desc: "参数错误" },
        { code: "3", desc: "业务失败（未登录、上传失败、风控验证止损等）" },
        { code: "4", desc: "视频号链接挂载失败，已转存草稿，需人工检查" },
      ],
      curlPublishExample: `curl -X POST http://127.0.0.1:30088/publish \\
  -H "Content-Type: application/json" \\
  -d '{
    "platform": "dy",
    "phone": "13800138000",
    "file": "/path/to/video.mp4",
    "title": "我的视频标题",
    "description": "视频简介",
    "tags": "效率工具 自动化"
  }'`,
      curlMultiPublishExample: `curl -X POST http://127.0.0.1:30088/publish \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone": "13800138000",
    "file": "https://example.com/video.mp4",
    "title": "我的视频标题",
    "description": "记录第一次完成自动化分发的完整流程",
    "shortTitle": "6到16字短标题",
    "tags": "效率工具 自动化",
    "platforms": ["dy", "sph", "blbl", "bjh", "tt", "ks", "xhs"]
  }'`,
      curlMultiPublishObjectExample: `curl -X POST http://127.0.0.1:30088/publish \\
  -H "Content-Type: application/json" \\
  -d '{
    "file": "/path/to/video.mp4",
    "title": "我的视频标题",
    "tags": "日常分享",
    "platforms": [
      { "platform": "dy", "phone": "13800138000" },
      { "platform": "sph", "phone": "13800138000" },
      { "platform": "ks", "phone": "13900139000" }
    ]
  }'`,
      mcpConfigExample: `{
  "mcpServers": {
    "openmedia": {
      "command": "node",
      "args": ["/path/to/OpenMedia/mcp/dist/index.js"],
      "env": {
        "OPENMEDIA_DIR": "/path/to/OpenMedia"
      }
    }
  }
}`,
      cliExamples: `# 1. 抖音 / 视频号扫码登录
openmedia cli login -p dy --phone 13800138000
openmedia cli login -p sph --phone 13800138000

# 2. 发布视频（简介、短标题、封面、合集或草稿）
openmedia cli publish -p sph --phone 13800138000 -f /path/to/video.mp4 \\
  -t "视频标题" --description "视频简介" --short-title "视频短标题" \\
  --cover /path/to/cover.jpg --collection "合集名称" --draft

# 3. 发布图文（快手 / 视频号支持 --music 歌名|歌手，视频号支持第三段搜索词）
openmedia cli publish -p ks --phone 13800138000 \\
  --images /path/to/images_dir -t "图文标题" --description "图文正文" --music "轻音乐|示例歌手"

# 4. 账号预检、历史查询与数据采集
openmedia cli accounts --json
openmedia cli history --json --days 7
openmedia cli stats-sync -p dy --phone 13800138000

# 5. 评论读取与安全回复（先 dry-run 预检，确认后再加 --execute）
openmedia cli comments -p ks --phone 13800138000
openmedia cli comments-reply -p ks --phone 13800138000 --file ./replies.json
openmedia cli comments-reply -p ks --phone 13800138000 --file ./replies.json --execute`,
      envRequirements: [
        { name: "Node.js", version: "20 LTS", desc: "推荐使用 Node.js 20，保证打包与脚本测试一致" },
        { name: "Yarn", version: "≥ 1.22", desc: "包管理器，yarn install 安装依赖" },
        { name: "Electron", version: "24（内置）", desc: "项目内置依赖，无需单独安装" },
        { name: "Puppeteer", version: "项目内置", desc: "核心自动化引擎，配合 puppeteer-in-electron 驱动窗口" },
        { name: "Chrome", version: "≥ 120", desc: "小红书真实 Chrome 模式与无头登录回退依赖本机浏览器" },
      ],
      configFiles: [
        {
          file: "src/renderer/utils/configUrl.js",
          desc: "渲染层平台配置（登录地址 / 上传地址 / UA / 列表页地址）",
        },
        {
          file: "src/main/config/ptConfig.js",
          desc: "主进程平台配置，需与 configUrl.js 保持一致（CLI / 主进程使用）",
        },
      ],
      uploadFiles: [
        {
          file: "src/main/services/upLoad/新平台.js",
          desc: "新建：实现 Puppeteer 视频上传自动化流程（参考 dy.js / ks.js / blbl.js）",
        },
        {
          file: "src/main/services/upLoad/ksImages.js · sphImages.js · ttImages.js",
          desc: "参考：图文发布（--images）与曲库背景音乐（imageMusic.js）实现",
        },
        {
          file: "src/main/services/upLoad/index.js",
          desc: "修改：注册新平台导出 export { default as mypt } from './mypt.js'",
        },
        {
          file: "src/main/services/upLoad/uploadTimeouts.js · closeWindow.js",
          desc: "参考：选择器等待、超时常量与任务完成后关窗逻辑",
        },
      ],
      statusFiles: [
        {
          file: "src/main/services/zt/新平台.js",
          desc: "新建：实现从平台列表页获取视频发布与审核状态",
        },
        {
          file: "src/main/services/zt/index.js",
          desc: "修改：import 新平台并加入 default export 对象",
        },
        {
          file: "src/main/services/dataStats/adapters.js",
          desc: "按需：新增平台粉丝 / 播放 / 点赞采集适配器（同步至数据大屏）",
        },
        {
          file: "src/main/services/comments/adapters.js",
          desc: "按需：新增平台评论读取与回复适配器",
        },
      ],
      rendererFiles: [
        {
          file: "src/renderer/layout/components/Sidebar/ptcion/新平台.png",
          desc: "放置平台图标，文件名与 configUrl.js 中平台 key 一致",
        },
        {
          file: "src/shared/publishPlatforms.js",
          desc: "统一平台元数据定义（code、别名、是否已自动化），GUI 文档与 /platforms 共用",
        },
        {
          file: "src/renderer/utils/getLoginInfo.js",
          desc: "登录态检测规则，新平台有特殊 Cookie 时同步更新",
        },
        {
          file: "src/renderer/styles/om-theme.scss",
          desc: "OpenMedia 全局极简主题样式变量与组件覆写",
        },
      ],
      cliAndMcpFiles: [
        {
          file: "src/main/cli/parsePublishArgs.js",
          desc: "publish 子命令参数与平台别名解析（--images / --music / --collection 等）",
        },
        {
          file: "src/main/cli/forwardToService.js",
          desc: "桌面端运行中将 CLI 发布请求转发至 POST /cli/publish 共用服务",
        },
        {
          file: "src/main/services/cliLogin/",
          desc: "按需：如需 CLI 终端扫码登录，参考 douyinCliLogin.js / sphCliLogin.js 新建",
        },
        {
          file: "mcp/src/tools/publish.ts",
          desc: "MCP publish_video 工具定义，补齐新平台映射与枚举",
        },
        {
          file: "mcp/src/index.ts · runner.ts",
          desc: "MCP 工具注册与可执行文件探测（优先探测 OpenMedia.app）",
        },
      ],
      allFiles: [
        { step: "1", file: "Node.js 20 LTS + Yarn", action: "安装" },
        { step: "2", file: "src/renderer/utils/configUrl.js", action: "修改" },
        { step: "2", file: "src/main/config/ptConfig.js", action: "修改" },
        { step: "2", file: "src/shared/publishPlatforms.js", action: "修改" },
        { step: "3", file: "src/main/services/upLoad/新平台.js", action: "新建" },
        { step: "3", file: "src/main/services/upLoad/index.js", action: "修改" },
        { step: "4", file: "src/main/services/zt/新平台.js & index.js", action: "新建/改" },
        { step: "4", file: "src/main/services/dataStats/adapters.js", action: "按需" },
        { step: "4", file: "src/main/services/comments/adapters.js", action: "按需" },
        { step: "5", file: "src/renderer/layout/components/Sidebar/ptcion/新平台.png", action: "新建" },
        { step: "5", file: "src/renderer/utils/getLoginInfo.js", action: "按需" },
        { step: "6", file: "src/main/cli/parsePublishArgs.js", action: "修改" },
        { step: "6", file: "mcp/src/tools/publish.ts", action: "修改" },
      ],
      configExample: `export default {
  // ...已有平台
  我的新平台: {
    index: "https://example.com/login",        // 登录页
    upload: "https://example.com/upload",      // 视频上传页
    imageUpload: "https://example.com/images", // 图文上传页（可选）
    useragent: "Mozilla/5.0 (...)",            // User-Agent
    listIndex: "https://example.com/manage",   // 内容管理页（状态回查用）
  },
};`,
      uploadTemplate: `import maybeClosePublishWindow from "./closeWindow.js";
import { WAIT_SELECTOR_APPEAR_MS, pollPageUntil } from "./uploadTimeouts.js";

export default async function (page, data, window, event) {
  console.log("开始处理新平台:", data.pt);

  // 1. 等待上传页面加载
  await page.waitForSelector('input[type="file"]', {
    timeout: WAIT_SELECTOR_APPEAR_MS,
  });

  // 2. 上传视频文件
  const fileInput = await page.$('input[type="file"]');
  await fileInput.uploadFile(data.filePath);

  // 3. 填写标题并回读校验
  await page.waitForSelector(".title-input", { timeout: WAIT_SELECTOR_APPEAR_MS });
  await page.type(".title-input", data.bt || data.textOtherName || "");

  // 4. 等待上传完成
  await pollPageUntil(page, async () => {
    const progress = await page.$eval(".upload-progress", (el) => el.textContent);
    return progress.includes("100%");
  });

  // 5. 点击发布按钮并等待结果
  await page.click(".publish-btn");

  // 6. 收尾关闭窗口
  await maybeClosePublishWindow(window, page);
}`,
    };
  },
  watch: {
    // 发布页「AI 生成 → 去配置」会带 ?tab=ai 跳过来；已在项目详情页时组件不会重建，需监听切换
    "$route.query.tab"(v) {
      if (["docs", "dev", "ai"].includes(v)) this.activeTab = v;
    },
  },
  mounted() {
    this.loadTelemetryPreference();
  },
  methods: {
    async loadTelemetryPreference() {
      try {
        const result = await ipcRenderer.invoke("telemetry:get-preference");
        if (!result || !result.ok) throw new Error((result && result.message) || "读取隐私设置失败");
        this.telemetryEnabled = result.enabled;
        this.telemetryEnforced = result.enforcedByEnvironment;
        this.telemetryLoaded = true;
      } catch (error) {
        this.$message.error(error.message);
      }
    },
    async saveTelemetryPreference(enabled) {
      this.telemetryBusy = true;
      try {
        const result = await ipcRenderer.invoke("telemetry:set-enabled", enabled);
        if (!result || !result.ok) throw new Error((result && result.message) || "保存隐私设置失败");
        this.telemetryEnabled = result.enabled;
        this.telemetryEnforced = result.enforcedByEnvironment;
        this.$message.success("隐私设置已保存，下次启动生效");
      } catch (error) {
        this.$message.error(error.message);
      } finally {
        this.telemetryBusy = false;
      }
    },
    openGitHubRepo() {
      window.open("https://github.com/EraAICode/OpenMedia", "_blank");
    },
    openGitHubIssues() {
      window.open("https://github.com/EraAICode/OpenMedia/issues", "_blank");
    },
    openUpstreamRepo() {
      window.open("https://github.com/hanliang97/MatrixMedia", "_blank");
    },
  },
};
</script>

<style rel="stylesheet/scss" lang="scss" scoped>
@import "@/styles/variables.scss";

.om-page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;

  .page-title {
    margin: 0 0 6px;
  }

  .page-desc {
    margin: 0;
  }
}

.head-links {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.om-about-card {
  .about-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 14px;
    margin-bottom: 14px;
    border-bottom: 1px solid #f0f0f0;
  }

  .about-brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .about-logo {
    width: 44px;
    height: 44px;
    border-radius: 10px;
    flex-shrink: 0;
  }

  .about-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }

  .about-title {
    font-size: 18px;
    font-weight: 700;
    color: #0d0d0d;
  }

  .om-pill {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 999px;
    background: #f4f4f4;
    border: 1px solid #e5e5e5;
    color: #5d5d5d;
  }

  .about-repo {
    font-size: 12.5px;
    color: #5d5d5d;
  }

  .about-features {
    margin-bottom: 14px;
  }

  .about-ack {
    font-size: 12.5px;
    color: #5d5d5d;
    line-height: 1.6;
    background: #fafafa;
    border: 1px solid #ededed;
    border-radius: 10px;
    padding: 10px 12px;

    a {
      color: #0d0d0d;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }
}

.overview-list {
  margin: 0;
  padding-left: 20px;
  color: #303133;
  line-height: 1.85;
  font-size: 13.5px;
}

.section-tip {
  margin: 0 0 12px;
  font-size: 13px;
  color: #5d5d5d;
  line-height: 1.6;
}

.doc-table {
  margin-bottom: 12px;
}

.code-block {
  margin-top: 8px;
}

.code-label {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.platform-table-label {
  margin-top: 4px;
}

.code-pre {
  margin: 0;
  padding: 12px 14px;
  background-color: #18181b;
  color: #e4e4e7;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.6;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

code {
  padding: 2px 6px;
  background-color: #f4f4f4;
  border: 1px solid #e8e8e8;
  border-radius: 5px;
  font-size: 12px;
  color: #0d0d0d;
}

.tab-toggle {
  margin-bottom: 16px;
  display: flex;
  gap: 10px;
}

.dev-section {
  margin-bottom: 24px;

  &:last-child {
    margin-bottom: 0;
  }

  h3 {
    margin: 0 0 10px;
    font-size: 15px;
    font-weight: 600;
    color: #0d0d0d;
    border-left: 3px solid #0d0d0d;
    padding-left: 10px;
  }
}
</style>
