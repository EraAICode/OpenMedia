<template>
  <div class="fans-dashboard">
    <div class="hero">
      <!-- 粉丝总览 + 每日净增 -->
      <div class="panel fans-panel">
        <div class="panel-head">
          <span class="panel-title">{{ metricLabel }}</span>
          <div class="metric-switch">
            <span
              v-for="m in metrics"
              :key="m.key"
              :class="['metric-opt', { active: metric === m.key }]"
              @click="metric = m.key"
            >{{ m.label }}</span>
          </div>
          <span class="panel-tip">{{ platforms.length }} 个平台 · {{ accountCount }} 个账号合计</span>
        </div>
        <div class="big-row">
          <div class="big-num">{{ fmt(totalFans) }}</div>
          <div class="chips">
            <span class="chip">今日 <b :class="cls(delta1)">{{ sign(delta1) }}</b></span>
            <span class="chip">近 7 天 <b :class="cls(delta7)">{{ sign(delta7) }}</b></span>
            <span class="chip">近 30 天 <b :class="cls(delta30)">{{ sign(delta30) }}</b></span>
          </div>
        </div>
        <div class="legend">
          <span class="legend-title">{{ metricLabel }}每日净增 · 近 30 天</span>
          <span v-for="p in platforms" :key="p.platform" class="legend-item">
            <i :style="{ background: colorOf(p.platform) }"></i>{{ p.platform }}
          </span>
        </div>
        <div class="bars-wrap" @mouseleave="hoverIdx = -1">
          <svg class="bars" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none">
            <line :x1="0" :x2="W" :y1="zeroY" :y2="zeroY" class="axis" />
            <rect
              v-if="hoverIdx >= 0"
              :x="hoverIdx * slot"
              :width="slot"
              y="0"
              :height="H"
              class="hover-band"
            />
            <g v-for="(day, i) in barDays" :key="day.date">
              <rect
                v-for="seg in day.segs"
                :key="seg.platform"
                :x="i * slot + slot * 0.18"
                :width="slot * 0.64"
                :y="seg.y"
                :height="Math.max(seg.h, 0.5)"
                :fill="colorOf(seg.platform)"
                rx="1.5"
              />
              <!-- 整列透明感应区，鼠标移到这一天任意高度都能看到明细 -->
              <rect :x="i * slot" :width="slot" y="0" :height="H" fill="transparent" @mouseenter="hoverIdx = i" />
            </g>
          </svg>
          <div v-if="hoverDay" class="bar-tip" :style="tipStyle">
            <div class="tip-date">{{ hoverDay.date }} · {{ metricLabel }}净增 <b :class="cls(hoverDay.total)">{{ sign(hoverDay.total) }}</b></div>
            <div v-if="!hoverDay.parts.length" class="tip-row muted">当天没有变化或未采集</div>
            <div v-for="x in hoverParts" :key="x.platform" class="tip-row">
              <i :style="{ background: colorOf(x.platform) }"></i>
              <span>{{ x.platform }}</span>
              <b :class="cls(x.v)">{{ sign(x.v) }}</b>
            </div>
          </div>
        </div>
        <div class="bar-labels">
          <span v-for="(d, i) in barDays" :key="d.date" :style="{ visibility: i % 5 === 0 || i === barDays.length - 1 ? 'visible' : 'hidden' }">
            {{ d.date.slice(5) }}
          </span>
        </div>
      </div>

      <!-- 用人话讲的分析 -->
      <div class="panel insight-panel">
        <div class="panel-head">
          <span class="panel-title">数据解读</span>
          <span class="panel-tip">按已同步数据自动生成</span>
        </div>
        <div v-if="!insights.length" class="empty">同步数据后这里会给出结论</div>
        <div v-for="(it, i) in insights" :key="i" class="insight">
          <span class="tag" :class="'tag-' + it.type">{{ it.tag }}</span>
          <span class="text" v-html="it.html"></span>
        </div>
      </div>
    </div>

    <!-- 按分组归类的账号卡片，点击进入该账号统计页 -->
    <div v-for="g in groupCards" :key="g.group" class="group-block">
      <div class="group-head">
        <span class="group-name">{{ g.group }}</span>
        <span class="group-sum">{{ metricLabel }} {{ fmt(g.fans) }} · 近 7 天 <b :class="cls(g.d7)">{{ sign(g.d7) }}</b></span>
      </div>
      <div class="pt-grid">
        <div
          v-for="p in g.cards"
          :key="p.key"
          class="pt-card"
          :title="`查看 ${g.group} · ${p.platform} 的详细数据`"
          @click="openAccount(g.group, p.platform)"
        >
          <div class="pt-head">
            <img v-if="icons[p.platform]" :src="icons[p.platform]" class="pt-icon" alt="" />
            <span class="pt-name">{{ p.platform }}</span>
            <span class="pt-sub">{{ p.accountName }}</span>
          </div>
          <div class="pt-num">{{ fmt(p.fans) }}</div>
          <div class="pt-chips">
            <span class="chip sm">今日 <b :class="cls(p.d1)">{{ sign(p.d1) }}</b></span>
            <span class="chip sm">7 天 <b :class="cls(p.d7)">{{ sign(p.d7) }}</b></span>
          </div>
          <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none">
            <path :d="p.area" :fill="colorOf(p.platform)" opacity="0.12" />
            <path :d="p.line" fill="none" :stroke="colorOf(p.platform)" stroke-width="1.6" vector-effect="non-scaling-stroke" />
          </svg>
          <div class="pt-foot">
            <div v-for="f in footFields" :key="f.key">
              <span>{{ f.label }}</span><b>{{ p.raw[f.key] ? fmt(p.raw[f.key]) : "-" }}</b>
            </div>
          </div>
          <div class="pt-sync">{{ syncText(p.meta) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { PT_ICONS } from "../ptIcons";

const COLORS = {
  抖音: "#22262e",
  视频号: "#f2a33a",
  快手: "#ff7043",
  哔哩哔哩: "#47a9f5",
  头条: "#e5534b",
  小红书: "#ff3b5c",
  百家号: "#5470f0",
};
const DAY = 86400000;

function shDate(ts) {
  return new Date(ts + 8 * 3600e3).toISOString().slice(0, 10);
}

export default {
  name: "FansDashboard",
  props: {
    accounts: { type: Array, default: () => [] },
  },
  data() {
    return {
      W: 600,
      H: 170,
      icons: PT_ICONS,
      metric: localStorage.getItem("dashboardMetric") || "fans",
      hoverIdx: -1,
      metrics: [
        { key: "fans", label: "粉丝数" },
        { key: "likes", label: "点赞数" },
        { key: "plays", label: "浏览数" },
      ],
    };
  },
  watch: {
    metric(v) {
      localStorage.setItem("dashboardMetric", v);
    },
  },
  computed: {
    hoverDay() {
      return this.hoverIdx >= 0 ? this.barDays[this.hoverIdx] : null;
    },
    hoverParts() {
      return this.hoverDay ? [...this.hoverDay.parts].sort((a, b) => b.v - a.v) : [];
    },
    tipStyle() {
      const pct = ((this.hoverIdx + 0.5) / 30) * 100;
      return pct > 60
        ? { right: `${100 - pct + 2}%` }
        : { left: `${pct + 2}%` };
    },
    metricLabel() {
      return { fans: "粉丝", likes: "点赞", plays: "浏览" }[this.metric];
    },
    footFields() {
      const all = [
        { key: "fans", label: "粉丝" },
        { key: "plays", label: "浏览" },
        { key: "likes", label: "点赞" },
        { key: "comments", label: "评论" },
        { key: "favorites", label: "收藏" },
      ];
      return all.filter((f) => f.key !== this.metric).slice(0, 3);
    },
    accountCount() {
      return this.accounts.length;
    },
    endDate() {
      let max = "";
      this.accounts.forEach((a) => {
        Object.keys(a.daily || {}).forEach((d) => {
          if (d > max) max = d;
        });
      });
      return max || shDate(Date.now());
    },
    // 近 31 天日期（多一天用于算第一天净增）
    dates() {
      const end = new Date(this.endDate + "T00:00:00Z").getTime();
      const out = [];
      for (let k = 30; k >= 0; k--) out.push(new Date(end - k * DAY).toISOString().slice(0, 10));
      return out;
    },
    // 平台 → { date → 指标合计 }
    byPlatform() {
      const map = new Map();
      for (const a of this.accounts) {
        if (!map.has(a.platform)) map.set(a.platform, { accounts: 0, series: {} });
        const p = map.get(a.platform);
        p.accounts += 1;
        for (const [date, snap] of Object.entries(a.daily || {})) {
          const cur = p.series[date] || (p.series[date] = { fans: 0, plays: 0, likes: 0, comments: 0, favorites: 0 });
          for (const k of Object.keys(cur)) {
            // 没采到的指标（如早期没有浏览数）不当 0 累加
            if (snap[k] != null) cur[k] += Number(snap[k]) || 0;
          }
        }
      }
      return map;
    },
    platforms() {
      const list = [];
      for (const [platform, p] of this.byPlatform.entries()) {
        const at = (date) => this.valueAt(p.series, date);
        const last = at(this.endDate);
        const fansSeries = this.dates.slice(1).map((d) => (at(d) ? at(d)[this.metric] : null));
        list.push({
          platform,
          accounts: p.accounts,
          fans: last ? last[this.metric] : 0,
          realFans: last ? last.fans : 0,
          likes: last ? last.likes : 0,
          comments: last ? last.comments : 0,
          favorites: last ? last.favorites : 0,
          d1: this.sumDiff(platform, 1),
          d7: this.sumDiff(platform, 7),
          d30: this.sumDiff(platform, 30),
          ...this.sparkPaths(fansSeries),
        });
      }
      return list.sort((a, b) => b.fans - a.fans);
    },
    groupCards() {
      let tree = {};
      try {
        tree = JSON.parse(localStorage.getItem("accountTree") || "{}");
      } catch (e) {
        tree = {};
      }
      const order = Object.keys(tree);
      const map = new Map();
      for (const a of this.accounts) {
        const series = a.daily || {};
        const dates = Object.keys(series).sort();
        const last = dates.length ? series[dates[dates.length - 1]] : {};
        const fansSeries = this.dates.slice(1).map((d) => (series[d] ? series[d][this.metric] : null));
        const card = {
          key: `${a.group}/${a.platform}/${a.key}`,
          platform: a.platform,
          accountName: a.accountName || a.group,
          meta: a.meta || {},
          fans: Number(last[this.metric]) || 0,
          raw: last,
          likes: Number(last.likes) || 0,
          comments: Number(last.comments) || 0,
          favorites: Number(last.favorites) || 0,
          d1: this.diff(series, 1),
          d7: this.diff(series, 7),
          ...this.sparkPaths(fansSeries),
        };
        if (!map.has(a.group)) map.set(a.group, { group: a.group, cards: [], fans: 0, d7: 0 });
        const g = map.get(a.group);
        g.cards.push(card);
        g.fans += card.fans;
        g.d7 += card.d7;
      }
      const rank = (n) => (order.indexOf(n) < 0 ? 999 : order.indexOf(n));
      const list = [...map.values()].sort((x, y) => rank(x.group) - rank(y.group));
      list.forEach((g) => g.cards.sort((x, y) => y.fans - x.fans));
      return list;
    },
    totalFans() {
      return this.platforms.reduce((s, p) => s + p.fans, 0);
    },
    delta1() {
      return this.platforms.reduce((s, p) => s + p.d1, 0);
    },
    delta7() {
      return this.platforms.reduce((s, p) => s + p.d7, 0);
    },
    delta30() {
      return this.platforms.reduce((s, p) => s + p.d30, 0);
    },
    slot() {
      return this.W / 30;
    },
    barDays() {
      const days = this.dates.slice(1).map((date, i) => {
        const prev = this.dates[i];
        const byPt = new Map();
        const k = this.metric;
        for (const acc of this.accounts) {
          const a = (acc.daily || {})[date];
          const b = (acc.daily || {})[prev];
          if (!a || !b || a[k] == null || b[k] == null) continue;
          const v = (Number(a[k]) || 0) - (Number(b[k]) || 0);
          if (v) byPt.set(acc.platform, (byPt.get(acc.platform) || 0) + v);
        }
        const parts = [...byPt.entries()].map(([platform, v]) => ({ platform, v }));
        return { date, parts, total: parts.reduce((s, x) => s + x.v, 0) };
      });
      let maxUp = 1;
      let maxDown = 0;
      days.forEach((d) => {
        maxUp = Math.max(maxUp, d.parts.filter((x) => x.v > 0).reduce((s, x) => s + x.v, 0));
        maxDown = Math.max(maxDown, -d.parts.filter((x) => x.v < 0).reduce((s, x) => s + x.v, 0));
      });
      const usable = this.H - 6;
      const scale = usable / (maxUp + maxDown);
      const zero = 3 + maxUp * scale;
      return days.map((d) => {
        let up = zero;
        let down = zero;
        const segs = d.parts.map((x) => {
          const h = Math.abs(x.v) * scale;
          if (x.v > 0) {
            up -= h;
            return { platform: x.platform, y: up, h };
          }
          const y = down;
          down += h;
          return { platform: x.platform, y, h };
        });
        const detail = d.parts.map((x) => `\n${x.platform} ${x.v > 0 ? "+" : ""}${x.v}`).join("");
        return { ...d, segs, detail, zero };
      });
    },
    zeroY() {
      return this.barDays.length ? this.barDays[0].zero : this.H - 3;
    },
    insights() {
      const out = [];
      const ps = this.platforms;
      if (!ps.length) return out;
      const gain7 = ps.filter((p) => p.d7 > 0).sort((a, b) => b.d7 - a.d7);
      if (gain7.length && this.delta7 > 0) {
        const top = gain7[0];
        const pct = Math.round((top.d7 / this.delta7) * 100);
        out.push({
          type: "up",
          tag: "增长",
          html: `近 7 天${this.metricLabel}增长最多的是 <b>${top.platform} +${top.d7}</b>，占全部净增的 <b>${pct}%</b>。`,
        });
      }
      const flat = ps.filter((p) => p.d7 <= 0).map((p) => p.platform);
      if (flat.length) {
        out.push({
          type: "warn",
          tag: "停滞",
          html: `<b>${flat.join("、")}</b> 近 7 天${this.metricLabel}没有增长，值得看看最近发的内容。`,
        });
      }
      // 账号维度：近 7 天涨粉最多的账号
      const accGain = this.accounts
        .map((a) => ({ a, v: this.diff(a.daily || {}, 7) }))
        .filter((x) => x.v > 0)
        .sort((x, y) => y.v - x.v)
        .slice(0, 3);
      if (accGain.length) {
        out.push({
          type: "acc",
          tag: "账号",
          html:
            `近 7 天${this.metricLabel}增长账号：` +
            accGain.map((x) => `<b>${x.a.accountName || x.a.group}·${x.a.platform} +${x.v}</b>`).join("，") +
            "。",
        });
      }
      // 互动：点赞 / 粉丝 比
      const ratio = ps
        .filter((p) => p.realFans >= 10 && p.likes > 0)
        .map((p) => ({ p, r: p.likes / p.realFans }))
        .sort((a, b) => b.r - a.r);
      if (ratio.length >= 2) {
        const hi = ratio[0];
        const lo = ratio[ratio.length - 1];
        out.push({
          type: "eng",
          tag: "互动",
          html: `粉丝互动最积极的是 <b>${hi.p.platform}</b>（每个粉丝 ${hi.r.toFixed(1)} 个赞），最低的是 ${lo.p.platform}（${lo.r.toFixed(1)}）。`,
        });
      }
      const now = Date.now();
      const stale = this.accounts.filter(
        (a) => (a.meta && a.meta.lastError) || !(a.meta && a.meta.lastCollectAt) || now - a.meta.lastCollectAt > DAY
      );
      if (stale.length) {
        out.push({
          type: "sync",
          tag: "同步",
          html:
            `${stale.length} 个账号超过 24 小时没同步或上次失败：` +
            stale.map((a) => `${a.accountName || a.group}·${a.platform}`).join("、") +
            "。",
        });
      }
      return out;
    },
  },
  methods: {
    valueAt(series, date) {
      // series 已在主进程补齐；窗口早于首个采集日时返回 null
      return series[date] || null;
    },
    diff(series, days) {
      const endKey = this.endDate;
      const startKey = new Date(new Date(endKey + "T00:00:00Z").getTime() - days * DAY)
        .toISOString()
        .slice(0, 10);
      const k = this.metric;
      const a = series[endKey];
      if (!a || a[k] == null) return 0;
      let b = series[startKey];
      if (!b || b[k] == null) {
        // 起点没有该指标：用窗口内最早有该指标的一天（不拿“没采集”当 0 算增长）
        const first = Object.keys(series)
          .sort()
          .find((d) => d >= startKey && d < endKey && series[d] && series[d][k] != null);
        b = first ? series[first] : null;
      }
      return b ? (Number(a[k]) || 0) - (Number(b[k]) || 0) : 0;
    },
    sumDiff(platform, days) {
      return this.accounts
        .filter((a) => a.platform === platform)
        .reduce((sum, a) => sum + this.diff(a.daily || {}, days), 0);
    },
    sparkPaths(values) {
      const pts = values.map((v, i) => ({ i, v })).filter((p) => p.v != null);
      if (pts.length < 2) return { line: "", area: "" };
      const min = Math.min(...pts.map((p) => p.v));
      const max = Math.max(...pts.map((p) => p.v));
      const span = max - min || 1;
      const n = values.length - 1;
      const xy = pts.map((p) => [(p.i / n) * 100, 30 - ((p.v - min) / span) * 26]);
      const line = xy.map((q, k) => `${k ? "L" : "M"}${q[0].toFixed(2)},${q[1].toFixed(2)}`).join(" ");
      const area = `${line} L${xy[xy.length - 1][0].toFixed(2)},32 L${xy[0][0].toFixed(2)},32 Z`;
      return { line, area };
    },
    openAccount(group, platform) {
      const path = `/data-stats/group/${group}/${platform}`;
      if (this.$route.path !== path) this.$router.push(path).catch(() => {});
    },
    syncText(meta) {
      if (meta && meta.lastError) return "上次同步失败";
      const t = meta && meta.lastCollectAt;
      if (!t) return "未同步";
      const m = Math.round((Date.now() - t) / 60000);
      if (m < 1) return "刚刚同步";
      if (m < 60) return `${m} 分钟前同步`;
      if (m < 1440) return `${Math.round(m / 60)} 小时前同步`;
      return `${Math.round(m / 1440)} 天前同步`;
    },
    colorOf(pt) {
      return COLORS[pt] || "#8a94a6";
    },
    fmt(n) {
      return Number(n || 0).toLocaleString("en-US");
    },
    sign(n) {
      return (n > 0 ? "+" : "") + this.fmt(n);
    },
    cls(n) {
      return n > 0 ? "pos" : n < 0 ? "neg" : "zero";
    },
  },
};
</script>

<style lang="scss" scoped>
.fans-dashboard {
  margin-bottom: 16px;
}
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(260px, 1fr);
  gap: 14px;
}
.panel {
  background: #fff;
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: 0 1px 2px rgba(20, 24, 40, 0.04), 0 0 0 1px rgba(20, 24, 40, 0.05);
}
.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 6px;
}
.panel-title {
  font-size: 14px;
  font-weight: 600;
  color: #1d2129;
}
.metric-switch {
  display: inline-flex;
  margin-left: 10px;
  margin-right: auto;
  background: #f2f4f7;
  border-radius: 8px;
  padding: 2px;
}
.metric-opt {
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 6px;
  color: #6b7380;
  cursor: pointer;
  &.active {
    background: #fff;
    color: #11151c;
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(20, 24, 40, 0.1);
  }
}
.panel-tip {
  font-size: 12px;
  color: #a0a7b4;
}
.big-row {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}
.big-num {
  font-size: 40px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: #11151c;
  font-variant-numeric: tabular-nums;
}
.chips,
.pt-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.chip {
  background: #f4f6f9;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  color: #6b7380;
  b {
    font-weight: 600;
    margin-left: 2px;
  }
  &.sm {
    padding: 2px 8px;
    font-size: 11px;
  }
}
.pos {
  color: #16a34a;
}
.neg {
  color: #dc2626;
}
.zero {
  color: #9aa1ad;
}
.legend {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
  margin: 14px 0 6px;
  font-size: 12px;
  color: #6b7380;
}
.legend-title {
  color: #1d2129;
  font-weight: 500;
  margin-right: 4px;
}
.legend-item i {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 4px;
}
.bars {
  width: 100%;
  height: 170px;
  display: block;
  .axis {
    stroke: #e5e8ee;
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
}
.bars-wrap {
  position: relative;
}
.hover-band {
  fill: rgba(20, 24, 40, 0.05);
}
.bar-tip {
  position: absolute;
  top: 6px;
  min-width: 150px;
  background: rgba(17, 21, 28, 0.92);
  color: #fff;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12px;
  pointer-events: none;
  z-index: 5;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
  .tip-date {
    margin-bottom: 4px;
    color: #d6dae1;
  }
  .tip-row {
    display: flex;
    align-items: center;
    gap: 6px;
    line-height: 1.7;
    i {
      width: 8px;
      height: 8px;
      border-radius: 2px;
    }
    b {
      margin-left: auto;
    }
    &.muted {
      color: #9aa1ad;
    }
  }
  .pos {
    color: #4ade80;
  }
  .neg {
    color: #f87171;
  }
  .zero {
    color: #c3c8d0;
  }
}
.bar-labels {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #a0a7b4;
  margin-top: 4px;
  span {
    flex: 1;
    text-align: center;
  }
}
.insight-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.insight {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  background: #f7f8fa;
  border-radius: 10px;
  padding: 9px 10px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #3b4250;
  ::v-deep b {
    color: #11151c;
    font-weight: 600;
  }
}
.tag {
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 6px;
  margin-top: 2px;
}
.tag-up { background: #e7f7ed; color: #15803d; }
.tag-warn { background: #fff4e0; color: #b45309; }
.tag-acc { background: #eaf2ff; color: #2563eb; }
.tag-eng { background: #f3ebff; color: #7c3aed; }
.tag-sync { background: #ffecec; color: #dc2626; }
.empty {
  font-size: 12px;
  color: #a0a7b4;
  padding: 20px 0;
  text-align: center;
}
.group-block {
  margin-top: 16px;
}
.group-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 0 2px 8px;
}
.group-name {
  font-size: 14px;
  font-weight: 600;
  color: #1d2129;
}
.group-sum {
  font-size: 12px;
  color: #8a93a3;
}
.pt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
}
.pt-sync {
  margin-top: 6px;
  font-size: 10.5px;
  color: #b0b6c1;
}
.pt-card {
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 6px 18px rgba(20, 24, 40, 0.08), 0 0 0 1px rgba(20, 24, 40, 0.08);
  }
  background: #fff;
  border-radius: 14px;
  padding: 13px 14px 12px;
  box-shadow: 0 1px 2px rgba(20, 24, 40, 0.04), 0 0 0 1px rgba(20, 24, 40, 0.05);
}
.pt-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.pt-icon {
  width: 18px;
  height: 18px;
  border-radius: 5px;
}
.pt-name {
  font-size: 13px;
  font-weight: 600;
  color: #1d2129;
}
.pt-sub {
  margin-left: auto;
  max-width: 50%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: #a0a7b4;
}
.pt-num {
  font-size: 24px;
  font-weight: 700;
  margin: 6px 0 6px;
  color: #11151c;
  font-variant-numeric: tabular-nums;
}
.spark {
  width: 100%;
  height: 34px;
  display: block;
  margin: 8px 0 6px;
}
.pt-foot {
  display: flex;
  justify-content: space-between;
  border-top: 1px solid #f0f2f5;
  padding-top: 7px;
  div {
    display: flex;
    flex-direction: column;
  }
  span {
    font-size: 10.5px;
    color: #a0a7b4;
  }
  b {
    font-size: 12.5px;
    color: #3b4250;
    font-weight: 600;
  }
}
@media (max-width: 1000px) {
  .hero {
    grid-template-columns: 1fr;
  }
}
</style>
