<template>
  <div class="ai-home">
    <!-- Hero 区：AI-Native 核心定位 -->
    <section class="hero-card">
      <div class="hero-top">
        <div class="hero-badges">
          <span class="pill pill-dark">AI-Native</span>
          <span class="pill">Local-First</span>
          <span class="pill pill-status" :class="{ 'is-online': apiOnline }">
            <i class="status-dot"></i>
            {{ apiOnline ? "本地 Agent 服务运行中 · 127.0.0.1:30088" : "本地 Agent 服务未连接 · 127.0.0.1:30088" }}
          </span>
        </div>
        <span class="version-tag">OpenMedia v{{ appVersion }}</span>
      </div>

      <h1 class="hero-title">能让 AI 做的，全都交给 AI</h1>
      <p class="hero-subtitle">
        将 8 平台视频分发、3 平台图文配乐、账号体检、7 平台数据复盘、3 平台评论草拟与文案生成全部封装为 AI Agent 可调用的本地工具。你只需完成一次登录与关键动作审核。
      </p>

      <div class="hero-actions">
        <el-button type="primary" size="medium" @click="copyText(mcpConfig, '已复制 MCP 配置 JSON，直接粘贴到 AI 客户端即可')">
          一键复制 MCP 配置
        </el-button>
        <el-button size="medium" @click="go('/project-detail?tab=ai')">
          配置 AI 文案模型
        </el-button>
        <el-button size="medium" @click="go('/video-manager')">
          手动发布视频
        </el-button>
      </div>
    </section>

    <!-- 人机分工卡片 -->
    <section class="division-grid">
      <div class="div-card human-card">
        <div class="div-head">
          <span class="div-badge human-badge">人只做 2 件事</span>
          <span class="div-tip">守住账号安全与内容底线</span>
        </div>
        <div class="div-list">
          <div class="div-item">
            <span class="step-num">1</span>
            <div>
              <div class="item-title">首次登录各平台账号</div>
              <div class="item-desc">扫码一次，Cookie 仅存本机独立分区，GUI / CLI / HTTP / MCP 全链路共用。</div>
            </div>
          </div>
          <div class="div-item">
            <span class="step-num">2</span>
            <div>
              <div class="item-title">审核关键发布与评论回复</div>
              <div class="item-desc">评论回复默认 dry-run 预检，敏感发布可存草稿箱，确认后再真发。</div>
            </div>
          </div>
        </div>
      </div>

      <div class="div-card ai-card">
        <div class="div-head">
          <span class="div-badge ai-badge">AI 自动执行</span>
          <span class="div-tip">Agent 一句话端到端完成</span>
        </div>
        <div class="chip-grid">
          <span class="cap-chip">8 平台视频发布</span>
          <span class="cap-chip">3 平台图文与配乐</span>
          <span class="cap-chip">掘金 Markdown 文章</span>
          <span class="cap-chip">登录态自动预检</span>
          <span class="cap-chip">7 平台数据采集复盘</span>
          <span class="cap-chip">评论拉取与草拟回复</span>
          <span class="cap-chip">标题 / 简介 / 标签生成</span>
          <span class="cap-chip">定时发布与失败截图</span>
        </div>
      </div>
    </section>

    <!-- 4 格实时接管状态条 -->
    <section class="stats-strip">
      <div class="stat-tile" @click="go('/data-stats')">
        <div class="stat-label">已接入账号</div>
        <div class="stat-value">{{ accountCount }} <span class="stat-unit">个账号</span></div>
        <div class="stat-sub">{{ groupCount }} 个分组 · 点击查看数据大屏</div>
      </div>
      <div class="stat-tile" @click="copyText(mcpConfig, '已复制 MCP 配置 JSON')">
        <div class="stat-label">MCP Server</div>
        <div class="stat-value">10 <span class="stat-unit">个标准 Tool</span></div>
        <div class="stat-sub">stdio 协议 · 点击复制配置</div>
      </div>
      <div class="stat-tile" @click="go('/project-detail')">
        <div class="stat-label">本地 HTTP API</div>
        <div class="stat-value">
          <span class="inline-dot" :class="{ on: apiOnline }"></span>
          {{ apiOnline ? "在线" : "未连接" }}
        </div>
        <div class="stat-sub">127.0.0.1:30088 · 点击查看接口文档</div>
      </div>
      <div class="stat-tile" @click="go('/project-detail?tab=ai')">
        <div class="stat-label">内置 AI 文案模型</div>
        <div class="stat-value stat-model" :title="aiModelLabel">{{ aiModelLabel }}</div>
        <div class="stat-sub">{{ aiConfigured ? "已加密保存 Key · 点击管理" : "未配置 · 点击添加 API Key" }}</div>
      </div>
    </section>

    <!-- 3 路快捷接入卡片 -->
    <section class="block">
      <div class="block-head">
        <h2 class="block-title">让 AI 立刻接手</h2>
        <span class="block-sub">三种标准接入方式，全部共用同一登录态与按账号并发发布队列</span>
      </div>
      <div class="connect-grid">
        <div class="connect-card">
          <div class="connect-head">
            <span class="connect-title">MCP 原生接入</span>
            <span class="pill pill-blue">推荐</span>
          </div>
          <p class="connect-desc">Claude Desktop / Cursor / Cline / Antigravity</p>
          <pre class="mini-code">{{ mcpSnippet }}</pre>
          <el-button size="mini" type="primary" @click="copyText(mcpConfig, '已复制完整 MCP 配置 JSON')">
            复制 MCP 配置
          </el-button>
        </div>

        <div class="connect-card">
          <div class="connect-head">
            <span class="connect-title">CLI + Agent Skills</span>
            <span class="pill">通用</span>
          </div>
          <p class="connect-desc">Claude Code / OpenAI Codex / OpenClaw / Hermes</p>
          <pre class="mini-code">{{ cliSnippet }}</pre>
          <el-button size="mini" @click="copyText(cliCopyText, '已复制 CLI 常用命令')">
            复制 CLI 命令
          </el-button>
        </div>

        <div class="connect-card">
          <div class="connect-head">
            <span class="connect-title">HTTP API 工作流</span>
            <span class="pill pill-green">30088</span>
          </div>
          <p class="connect-desc">Dify / n8n / LangChain / Python &amp; Node 脚本</p>
          <pre class="mini-code">{{ httpSnippet }}</pre>
          <el-button size="mini" @click="copyText(httpCopyText, '已复制多平台 HTTP curl 示例')">
            复制 curl 示例
          </el-button>
        </div>
      </div>
    </section>

    <!-- 高频 AI 指令模板 -->
    <section class="block">
      <div class="block-head">
        <h2 class="block-title">高频 AI 指令模板</h2>
        <span class="block-sub">接好 MCP 或 CLI Skill 后，直接把下面任意一句话发给你的 AI Agent</span>
      </div>
      <div class="prompt-grid">
        <div v-for="item in promptTemplates" :key="item.title" class="prompt-card">
          <div class="prompt-head">
            <span class="prompt-title">{{ item.title }}</span>
            <span class="prompt-tools">{{ item.tools }}</span>
          </div>
          <p class="prompt-text">“{{ item.prompt }}”</p>
          <el-button size="mini" @click="copyText(item.prompt, `已复制「${item.title}」指令`)">
            复制发给 AI
          </el-button>
        </div>
      </div>
    </section>
  </div>
</template>

<script>
import { ipcRenderer } from "electron";
import packageInfo from "../../../../package.json";

export default {
  name: "AiHome",
  data() {
    const mcpConfigObj = {
      mcpServers: {
        openmedia: {
          command: "node",
          args: ["/path/to/OpenMedia/mcp/dist/index.js"],
          env: {
            OPENMEDIA_DIR: "/path/to/OpenMedia",
          },
        },
      },
    };
    return {
      appVersion: packageInfo.version,
      apiOnline: false,
      groupCount: 0,
      accountCount: 0,
      aiConfigured: false,
      aiModelLabel: "未配置",
      mcpConfig: JSON.stringify(mcpConfigObj, null, 2),
      mcpSnippet: `"openmedia": {
  "command": "node",
  "args": ["<OPENMEDIA_DIR>/mcp/dist/index.js"]
}`,
      cliSnippet: `openmedia cli accounts --json
openmedia cli publish -p dy \\
  --phone <分组> -f video.mp4 -t "标题"`,
      cliCopyText: `openmedia cli accounts --json\nopenmedia cli publish -p dy --phone 13800138000 -f /path/to/video.mp4 -t "我的视频标题" --description "视频简介" --tags "效率工具 自动化"`,
      httpSnippet: `curl -X POST http://127.0.0.1:30088/publish \\
  -H "Content-Type: application/json" \\
  -d '{"platforms":["dy","sph","ks"],...}'`,
      httpCopyText: `curl -X POST http://127.0.0.1:30088/publish \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "phone": "13800138000",\n    "file": "/path/to/video.mp4",\n    "title": "我的视频标题",\n    "description": "视频简介",\n    "shortTitle": "6到16字短标题",\n    "tags": "效率工具 自动化",\n    "platforms": ["dy", "sph", "ks"]\n  }'`,
      promptTemplates: [
        {
          title: "一键多平台分发",
          tools: "list_accounts → publish_video",
          prompt: "先检查我所有已登录账号，把 /path/to/video.mp4 同步发到抖音、视频号、快手和 B 站，标题按各平台风格微调，标签最多 4 个，发完汇总每条状态。",
        },
        {
          title: "自动数据复盘",
          tools: "sync_account_stats → get_account_stats",
          prompt: "同步我全部账号的最新数据，对比最近 7 天的粉丝、点赞和播放增量，按平台排序并给出 3 条可执行的下周选题建议。",
        },
        {
          title: "评论安全巡检",
          tools: "list_comments → reply_comment (dry-run)",
          prompt: "拉取抖音和快手最近作品的未回复评论，筛选出高价值提问并拟好回复，先用 dry-run 模式列出预览清单，等我确认后再真正发送。",
        },
        {
          title: "图文配乐发布",
          tools: "cli publish --images --music",
          prompt: "把 /path/to/images_dir 里的图片按顺序发到快手和视频号图文，帮我写好标题和正文，并从平台曲库匹配一首轻快的背景音乐。",
        },
      ],
    };
  },
  mounted() {
    this.loadAccountsSummary();
    this.checkApiHealth();
    this.loadAiModelSummary();
    // 启动时 permission store 可能异步回填 accountTree，补一次刷新确保显示真实数量
    this._accTimer = setTimeout(() => this.loadAccountsSummary(), 900);
  },
  beforeDestroy() {
    if (this._accTimer) clearTimeout(this._accTimer);
  },
  methods: {
    go(path) {
      if (this.$route.fullPath !== path) {
        this.$router.push(path);
      }
    },
    async loadAccountsSummary() {
      try {
        const tree = JSON.parse(localStorage.getItem("accountTree") || "{}");
        const groups = Object.keys(tree).filter(Boolean);
        let count = 0;
        for (const g of groups) {
          const children = (tree[g] && tree[g].children) || [];
          count += children.length;
        }
        if (count > 0 || groups.length > 0) {
          this.groupCount = groups.length;
          this.accountCount = count;
          return;
        }
      } catch (_) {}
      try {
        const res = await ipcRenderer.invoke("stats:get-overview");
        const list = (res && res.accounts) || [];
        if (list.length) {
          this.groupCount = new Set(list.map((a) => a.group).filter(Boolean)).size;
          this.accountCount = list.length;
        }
      } catch (_) {}
    },
    async checkApiHealth() {
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 1500) : null;
        const res = await fetch("http://127.0.0.1:30088/test", ctrl ? { signal: ctrl.signal } : undefined);
        if (timer) clearTimeout(timer);
        if (!res.ok) {
          this.apiOnline = false;
          return;
        }
        const json = await res.json();
        this.apiOnline = Boolean(json && json.success);
      } catch (_) {
        this.apiOnline = false;
      }
    },
    async loadAiModelSummary() {
      try {
        const res = await ipcRenderer.invoke("ai:list-providers");
        if (!res || !res.ok) return;
        const list = res.providers || [];
        const def = list.find((p) => p.isDefault) || list[0];
        if (def) {
          this.aiConfigured = true;
          this.aiModelLabel = def.model || def.name || "已配置";
        }
      } catch (_) {
        /* 保持默认未配置文案 */
      }
    },
    async copyText(text, okMsg) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
        }
        this.$message.success(okMsg || "已复制到剪贴板");
      } catch (e) {
        this.$message.error("复制失败，请手动选中复制");
      }
    },
  },
};
</script>

<style lang="scss" scoped>
.ai-home {
  padding: 16px 24px 24px;
  max-width: 1180px;
  margin: 0 auto;
}

.hero-card {
  background: #fafafa;
  border: 1px solid #e7e7e7;
  border-radius: 18px;
  padding: 18px 22px;
  margin-bottom: 12px;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.hero-badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #e2e2e2;
  color: #3f3f46;
}

.pill-dark {
  background: #0d0d0d;
  color: #ffffff;
  border-color: #0d0d0d;
}

.pill-blue {
  background: #eff6ff;
  border-color: #bfdbfe;
  color: #1d4ed8;
}

.pill-green {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #047857;
}

.pill-status {
  color: #71717a;
  &.is-online {
    background: #ecfdf5;
    border-color: #a7f3d0;
    color: #047857;
  }
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #a1a1aa;
}

.is-online .status-dot {
  background: #10b981;
}

.version-tag {
  font-size: 12px;
  color: #71717a;
  font-weight: 500;
}

.hero-title {
  margin: 0 0 8px;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: #0d0d0d;
  line-height: 1.25;
}

.hero-subtitle {
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.65;
  color: #52525b;
  max-width: 780px;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* 人机分工 */
.division-grid {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 14px;
  margin-bottom: 14px;
}

.div-card {
  background: #ffffff;
  border: 1px solid #e7e7e7;
  border-radius: 16px;
  padding: 16px 18px;
}

.div-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.div-badge {
  font-size: 12px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
}

.human-badge {
  background: #f4f4f5;
  color: #18181b;
}

.ai-badge {
  background: #0d0d0d;
  color: #ffffff;
}

.div-tip {
  font-size: 12px;
  color: #71717a;
}

.div-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.div-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.step-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
  color: #0d0d0d;
  font-size: 11.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}

.item-title {
  font-size: 13px;
  font-weight: 600;
  color: #0d0d0d;
  margin-bottom: 2px;
}

.item-desc {
  font-size: 12px;
  color: #71717a;
  line-height: 1.45;
}

.chip-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cap-chip {
  font-size: 12px;
  font-weight: 500;
  color: #18181b;
  background: #f8f8f9;
  border: 1px solid #e5e5e7;
  border-radius: 8px;
  padding: 6px 10px;
}

/* 4 格实时接管状态条 */
.stats-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 16px;
}

.stat-tile {
  background: #ffffff;
  border: 1px solid #e7e7e7;
  border-radius: 14px;
  padding: 14px 16px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: #c8c8c8;
    background: #fcfcfc;
  }
}

.stat-label {
  font-size: 12px;
  color: #71717a;
  margin-bottom: 6px;
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  color: #0d0d0d;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.stat-model {
  font-size: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
}

.stat-unit {
  font-size: 12.5px;
  font-weight: 500;
  color: #52525b;
}

.stat-sub {
  font-size: 11.5px;
  color: #8f8f8f;
}

.inline-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d4d4d8;
  &.on {
    background: #10b981;
  }
}

/* 区块标题 */
.block {
  margin-bottom: 20px;
}

.block-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.block-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #0d0d0d;
}

.block-sub {
  font-size: 12.5px;
  color: #71717a;
}

/* 3 路快捷接入 */
.connect-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.connect-card {
  background: #ffffff;
  border: 1px solid #e7e7e7;
  border-radius: 14px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
}

.connect-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.connect-title {
  font-size: 14px;
  font-weight: 700;
  color: #0d0d0d;
}

.connect-desc {
  margin: 0 0 10px;
  font-size: 12px;
  color: #71717a;
}

.mini-code {
  margin: 0 0 12px;
  padding: 10px 11px;
  background: #18181b;
  color: #e4e4e7;
  border-radius: 9px;
  font-family: "SF Mono", Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
  overflow-x: auto;
  flex: 1;
}

/* 高频 AI 指令 */
.prompt-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.prompt-card {
  background: #ffffff;
  border: 1px solid #e7e7e7;
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.prompt-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.prompt-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #0d0d0d;
}

.prompt-tools {
  font-family: "SF Mono", Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  color: #52525b;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
  padding: 2px 7px;
  border-radius: 6px;
}

.prompt-text {
  margin: 0 0 10px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #3f3f46;
  flex: 1;
}
</style>
