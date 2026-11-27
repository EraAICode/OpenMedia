import { buildCollectAccounts, collectAccounts, getOverviewStats } from "@/utils/statsApi";

/**
 * 数据自动同步：应用启动 1 分钟后检查一次，之后每 30 分钟检查；
 * 只采集超过 STALE_MS 没同步过的账号（与手动「同步全部数据」共用主进程采集队列，
 * 主进程已有采集任务时本轮跳过）。完成后广播 stats-auto-synced 事件供页面刷新。
 */
export const AUTO_SYNC_STALE_MS = 6 * 3600 * 1000;
const CHECK_MS = 30 * 60 * 1000;
const FIRST_DELAY_MS = 60 * 1000;

let started = false;
let running = false;

export function isAutoSyncRunning() {
  return running;
}

export async function runAutoStatsSync() {
  if (running) return;
  running = true;
  window.dispatchEvent(new CustomEvent("stats-auto-sync", { detail: { status: "running" } }));
  try {
    const overview = await getOverviewStats();
    const lastOf = new Map();
    for (const a of (overview && overview.accounts) || []) {
      const t = (a.meta && a.meta.lastCollectAt) || 0;
      const k = `${a.group}/${a.platform}`;
      lastOf.set(k, Math.max(lastOf.get(k) || 0, t));
    }
    const now = Date.now();
    const stale = buildCollectAccounts().filter(
      (acc) => now - (lastOf.get(`${acc.group}/${acc.platform}`) || 0) > AUTO_SYNC_STALE_MS
    );
    if (stale.length) await collectAccounts(stale);
  } catch (e) {
    console.warn("[auto-stats-sync] 失败:", e && e.message);
  } finally {
    running = false;
    window.dispatchEvent(new CustomEvent("stats-auto-sync", { detail: { status: "done" } }));
  }
}

export function startAutoStatsSync() {
  if (started) return;
  started = true;
  setTimeout(runAutoStatsSync, FIRST_DELAY_MS);
  setInterval(runAutoStatsSync, CHECK_MS);
}
