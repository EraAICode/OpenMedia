"use strict";

/**
 * 数据统计本地存储（userData/data-stats/<分组>/<平台>/）：
 *   daily.json  每日总量快照 { "YYYY-MM-DD": { fans, plays, likes, comments, favorites, shares } }
 *   works.json  作品列表 + 发布增长封闭记录
 *   meta.json   { lastCollectAt, lastError, workCount }
 *
 * 日趋势口径：所有平台统一为「当日总量快照」；抖音/视频号额外回填粉丝历史（只补缺日期）。
 */

const fs = require("fs");
const path = require("path");
const { app } = require("electron");

const METRIC_KEYS = ["fans", "plays", "likes", "comments", "favorites", "shares"];

function baseDir() {
  return path.join(app.getPath("userData"), "data-stats");
}

function safeSeg(name) {
  return String(name || "未命名").replace(/[\\/:*?"<>|]/g, "_");
}

/* ---------------- 账号身份归一 ----------------
 * 统计数据按「平台账号」存，不按调用方传入的名字存：GUI 传分组名（如「科技数码」），
 * CLI/HTTP 传 phone（如「科技数码-示例账号A」），历史上会存成两份、总览重复累加。
 * 这里统一解析成账号记录的 accountKey（与登录 partition 同一主键）。
 */
let _recordsCache = null;
let _recordsAt = 0;
function accountRecords() {
  if (_recordsCache && Date.now() - _recordsAt < 5000) return _recordsCache;
  try {
    // eslint-disable-next-line global-require
    const lookup = require("../accountLookup.js");
    _recordsCache = lookup.listAllAccountRecords();
  } catch (_) {
    _recordsCache = [];
  }
  _recordsAt = Date.now();
  return _recordsCache;
}

function identity() {
  // eslint-disable-next-line global-require
  return require("../../../shared/accountIdentity.js");
}

/** 按传入的分组名 / phone / accountKey 找账号记录（平台必须一致） */
function findRecord(name, platform) {
  const input = String(name || "").trim();
  const pt = String(platform || "").trim();
  if (!input || !pt) return null;
  const { recordAccountKeyOf, recordGroupOf, sanitizeAccountKey } = identity();
  const rows = accountRecords().filter((r) => String(r.pt || "").trim() === pt);
  const hit =
    rows.find((r) => String(r.phone || "").trim() === input) ||
    rows.find((r) => recordAccountKeyOf(r) === sanitizeAccountKey(input)) ||
    rows.find((r) => recordAccountKeyOf(r) === identity().legacyPhoneGroup(input));
  if (hit) return hit;
  // 只传分组名：该分组下此平台只有一个账号时才能唯一确定
  const inGroup = rows.filter((r) => recordGroupOf(r) === input);
  return inGroup.length === 1 ? inGroup[0] : null;
}

function resolveKey(name, platform) {
  const rec = findRecord(name, platform);
  return rec ? identity().recordAccountKeyOf(rec) : String(name || "");
}

function accountDir(group, platform) {
  return path.join(baseDir(), safeSeg(resolveKey(group, platform)), safeSeg(platform));
}

/** 合并两份 daily：同一天字段取并集，目标已有的值优先 */
function mergeDailyObjects(target, extra) {
  const out = { ...target };
  for (const [date, snap] of Object.entries(extra || {})) {
    const cur = out[date] || {};
    const merged = { ...cur };
    for (const [k, v] of Object.entries(snap || {})) {
      if (merged[k] == null && v != null) merged[k] = v;
    }
    out[date] = merged;
  }
  return out;
}

/**
 * 把旧的按分组名 / phone 存的目录合并进账号主键目录。
 * 被合并的旧目录移到 data-stats/_legacy/ 下保留，不删除。
 */
function migrateLegacyDirs() {
  const root = baseDir();
  if (!fs.existsSync(root)) return;
  for (const dirName of fs.readdirSync(root)) {
    if (dirName.startsWith("_")) continue;
    const gDir = path.join(root, dirName);
    if (!fs.statSync(gDir).isDirectory()) continue;
    for (const platform of fs.readdirSync(gDir)) {
      const pDir = path.join(gDir, platform);
      if (!fs.statSync(pDir).isDirectory()) continue;
      const key = safeSeg(resolveKey(dirName, platform));
      if (key === dirName) continue;
      const dest = path.join(root, key, platform);
      try {
        const fromDaily = readJson(path.join(pDir, "daily.json"), {});
        const toDaily = readJson(path.join(dest, "daily.json"), {});
        writeJson(path.join(dest, "daily.json"), mergeDailyObjects(toDaily, fromDaily));
        const fromMeta = readJson(path.join(pDir, "meta.json"), {});
        const toMeta = readJson(path.join(dest, "meta.json"), {});
        if (!fs.existsSync(path.join(dest, "meta.json")) ||
            (fromMeta.lastCollectAt || 0) > (toMeta.lastCollectAt || 0)) {
          writeJson(path.join(dest, "meta.json"), { ...toMeta, ...fromMeta });
          if (fs.existsSync(path.join(pDir, "works.json"))) {
            fs.copyFileSync(path.join(pDir, "works.json"), path.join(dest, "works.json"));
          }
        } else if (!fs.existsSync(path.join(dest, "works.json")) &&
                   fs.existsSync(path.join(pDir, "works.json"))) {
          fs.copyFileSync(path.join(pDir, "works.json"), path.join(dest, "works.json"));
        }
        const legacy = path.join(root, "_legacy", `${dirName}`, platform);
        fs.mkdirSync(path.dirname(legacy), { recursive: true });
        fs.renameSync(pDir, fs.existsSync(legacy) ? `${legacy}-${Date.now()}` : legacy);
      } catch (e) {
        console.warn("[data-stats] 合并旧目录失败:", dirName, platform, e && e.message);
      }
    }
    try {
      if (fs.readdirSync(gDir).length === 0) fs.rmdirSync(gDir);
    } catch (_) {}
  }
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function todayStr(now = Date.now()) {
  const d = new Date(now + 8 * 3600e3);
  return d.toISOString().slice(0, 10);
}

/* ---------------- daily ---------------- */

function readDaily(group, platform) {
  return readJson(path.join(accountDir(group, platform), "daily.json"), {});
}

function writeDaily(group, platform, daily) {
  writeJson(path.join(accountDir(group, platform), "daily.json"), daily);
}

/**
 * 合并一次采集到 daily：写入当日总量快照；fansHistory 只回填缺失日期。
 */
function mergeDaily(group, platform, overview, fansHistory, now = Date.now()) {
  const daily = readDaily(group, platform);
  const today = todayStr(now);
  const snap = {};
  for (const k of METRIC_KEYS) {
    const v = Number(overview && overview[k]);
    if (Number.isFinite(v)) snap[k] = v;
  }
  daily[today] = { ...daily[today], ...snap };
  for (const point of fansHistory || []) {
    if (!point || !point.date) continue;
    if (!daily[point.date]) daily[point.date] = {};
    if (daily[point.date].fans == null) {
      daily[point.date].fans = Number(point.value) || 0;
    }
  }
  writeDaily(group, platform, daily);
  return daily;
}

/* ---------------- works（发布增长） ---------------- */

function readWorks(group, platform) {
  return readJson(path.join(accountDir(group, platform), "works.json"), {
    works: [],
  });
}

function writeWorks(group, platform, data) {
  writeJson(path.join(accountDir(group, platform), "works.json"), data);
}

const WORK_STAT_KEYS = ["play", "like", "comment", "share", "favorite", "fansDelta"];

function pickStats(w) {
  const out = {};
  for (const k of WORK_STAT_KEYS) out[k] = w[k] == null ? null : w[k];
  return out;
}

/**
 * 合并作品列表，实现「发布增长」口径：
 * - 新出现的作品：登记基线（首次见到时的值），并封闭「比它早且尚未封闭」的最近一条
 * - 已有作品：更新当前累计值
 * - 展示时优先用封闭值（closedStats），未封闭用当前值
 */
function mergeWorks(group, platform, newWorks, now = Date.now()) {
  const data = readWorks(group, platform);
  const byId = new Map(data.works.map((w) => [w.workId, w]));
  // 首次全量导入时不做封闭：封闭语义是「两次采集之间出现了新发布」，
  // 首次导入没有历史基线，全部登记为未封闭
  const isFirstImport = data.works.length === 0;

  // 接口返回按发布时间倒序；先升序处理，便于「上一条」封闭逻辑
  const sorted = [...(newWorks || [])]
    .filter((w) => w && w.workId)
    .sort((a, b) => (a.publishTime || 0) - (b.publishTime || 0));

  for (const w of sorted) {
    const existing = byId.get(w.workId);
    if (existing) {
      Object.assign(existing, pickStats(w), { updatedAt: now });
      if (w.title) existing.title = w.title;
      if (w.url) existing.url = w.url;
      continue;
    }
    // 新作品：封闭比它早的最近一条未封闭作品（仅非首次导入时）
    if (!isFirstImport) {
      const earlier = data.works
        .filter((x) => !x.closedStats && (x.publishTime || 0) < (w.publishTime || 0))
        .sort((a, b) => (b.publishTime || 0) - (a.publishTime || 0))[0];
      if (earlier) {
        earlier.closedStats = pickStats(earlier);
        earlier.closedAt = now;
      }
    }
    const row = {
      workId: w.workId,
      title: w.title || "(无标题)",
      url: w.url || "",
      publishTime: w.publishTime || 0,
      ...pickStats(w),
      baselineStats: pickStats(w),
      closedStats: null,
      closedAt: null,
      firstSeenAt: now,
      updatedAt: now,
    };
    data.works.push(row);
    byId.set(row.workId, row);
  }

  // 展示按发布时间倒序
  data.works.sort((a, b) => (b.publishTime || 0) - (a.publishTime || 0));
  writeWorks(group, platform, data);
  return data;
}

/* ---------------- meta ---------------- */

function writeMeta(group, platform, patch) {
  const file = path.join(accountDir(group, platform), "meta.json");
  const meta = readJson(file, {});
  writeJson(file, { ...meta, ...patch });
}

/* ---------------- 采集日志 ---------------- */

const MAX_COLLECT_LOGS = 100;

function collectLogFile() {
  return path.join(baseDir(), "collect-logs.json");
}

/** 追加一次采集任务记录（新记录在前，最多保留 100 次） */
function appendCollectLog(taskLog) {
  const logs = readJson(collectLogFile(), []);
  logs.unshift(taskLog);
  writeJson(collectLogFile(), logs.slice(0, MAX_COLLECT_LOGS));
}

function readCollectLogs() {
  return readJson(collectLogFile(), []);
}

/* ---------------- 读取与聚合 ---------------- */

/** 单账号完整数据（平台页用） */
function readAccount(group, platform) {
  return {
    group,
    platform,
    daily: readDaily(group, platform),
    works: readWorks(group, platform).works,
    meta: readJson(path.join(accountDir(group, platform), "meta.json"), {}),
  };
}

/** 列出已采集的账号 */
function listAccounts() {
  const out = [];
  const root = baseDir();
  if (!fs.existsSync(root)) return out;
  migrateLegacyDirs();
  for (const group of fs.readdirSync(root)) {
    if (group.startsWith("_")) continue;
    const gDir = path.join(root, group);
    if (!fs.statSync(gDir).isDirectory()) continue;
    for (const platform of fs.readdirSync(gDir)) {
      const pDir = path.join(gDir, platform);
      if (!fs.statSync(pDir).isDirectory()) continue;
      const rec = findRecord(group, platform);
      const { recordGroupOf, recordAccountNameOf } = identity();
      out.push({
        // group 保持为分组名（表格按分组展示、点击进入分组页）；key 为存储主键
        group: rec ? recordGroupOf(rec) : group,
        accountName: rec ? recordAccountNameOf(rec) : group,
        key: group,
        platform,
        meta: readJson(path.join(pDir, "meta.json"), {}),
      });
    }
  }
  return out;
}

/** 单账号 daily → 按日期升序、缺失指标沿用前一天的值（未采集的天不算 0） */
function filledDaily(daily, dates) {
  const own = Object.keys(daily).sort();
  if (!own.length) return {};
  const first = own[0];
  const out = {};
  const carry = {};
  for (const date of dates) {
    if (date < first) continue;
    const snap = daily[date] || {};
    for (const k of METRIC_KEYS) {
      const v = snap[k];
      if (v != null && Number.isFinite(Number(v))) carry[k] = Number(v);
    }
    out[date] = { ...carry };
  }
  return out;
}

/** 全账号按日聚合（所有账号总览页用）；accounts 附最新快照与补齐后的 daily */
function readOverview() {
  const list = listAccounts();
  const raw = list.map((acc) => readDaily(acc.key, acc.platform));
  const dateSet = new Set();
  raw.forEach((d) => Object.keys(d).forEach((k) => dateSet.add(k)));
  const dates = [...dateSet].sort();
  const merged = {};
  const accounts = list.map((acc, i) => {
    const daily = filledDaily(raw[i], dates);
    const ds = Object.keys(daily);
    const latest = ds.length ? daily[ds[ds.length - 1]] : null;
    for (const [date, snap] of Object.entries(daily)) {
      if (!merged[date]) {
        merged[date] = { fans: 0, plays: 0, likes: 0, comments: 0, favorites: 0, shares: 0 };
      }
      for (const k of METRIC_KEYS) merged[date][k] += Number(snap[k]) || 0;
    }
    return { ...acc, latest, daily };
  });
  return { daily: merged, accounts };
}

module.exports = {
  METRIC_KEYS,
  mergeDaily,
  mergeWorks,
  readDaily,
  readWorks,
  readAccount,
  readOverview,
  listAccounts,
  writeMeta,
  appendCollectLog,
  readCollectLogs,
  todayStr,
};
