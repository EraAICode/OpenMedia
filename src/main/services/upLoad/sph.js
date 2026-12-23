import path from "path";
import fs from "fs";
import {
  normalizeCoverForUpload,
  resolveSiblingShareCover,
  SHARE_COVER_TARGET_WIDTH,
  SHARE_COVER_TARGET_HEIGHT,
} from "../coverCompat.js";
import maybeClosePublishWindow from "./closeWindow.js";
import { head, matchesHead, replaceAllText } from "./textReadback.js";
import { resolveVideoLinkOption } from "../../../shared/videoLink.js";
import {
  isCreativeStatementNone,
  resolveSphCreativeStatementLabel,
} from "../../../shared/creativeStatement.js";
import { attachSphVideoLink } from "./sphLink.js";
import {
  WAIT_SELECTOR_APPEAR_MS,
  WAIT_UPLOAD_PROCESSING_MS,
  pollPageUntil,
} from "./uploadTimeouts.js";
import { buildPlatformVideoText } from "../../../shared/videoMetadata.js";
import {
  readPageUrl,
  readPageText,
  replyPublishFailure,
  replyPublishOutcome,
} from "./publishOutcome.js";

/**
 * 在 wujie 影子树里实时查询并点击。
 *
 * 不要对 wujie 内元素用 waitForSelector + ElementHandle.click()：
 * 视频处理完成等时机平台会整段重渲染影子树，句柄随即指向已分离节点，
 * CDP 取不到布局盒子，报「Node is either not clickable or not an HTMLElement」
 * （e2e 实测存草稿按钮点击因此炸掉整个流程）。这里改为点击瞬间重新查询节点
 * 并走 DOM click（与库内其余 sph evaluate 点击同一模式），带重试容忍短暂消失。
 *
 * @param {import("puppeteer-core").Page} page
 * @param {string} selector 影子树内的选择器（不含 wujie-app 前缀与 >>>）
 * @param {object} [options]
 * @param {number} [options.timeout] 轮询窗口总时长，默认 10s
 * @param {number} [options.interval] 轮询间隔，默认 400ms
 * @param {string} [options.label] 抛错时的业务名（如「视频号保存草稿按钮」）
 * @param {boolean} [options.focus] 点击后聚焦该元素（输入框用）
 * @returns {Promise<boolean>} 是否成功点击到节点
 */
async function clickSphShadow(
  page,
  selector,
  { timeout = 10000, interval = 400, label = "", focus = false } = {}
) {
  const deadline = Date.now() + Math.max(timeout, 0);
  do {
    let clicked = false;
    try {
      clicked = await page.evaluate(
        ({ sel, needFocus }) => {
          const app = document.querySelector("wujie-app.wujie_iframe");
          if (!app || !app.shadowRoot) return false;
          const el = app.shadowRoot.querySelector(sel);
          if (!el) return false;
          // 按钮 disabled（视频处理/封面裁剪未完成）或不可见时不硬点，等下一轮
          if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
          if (
            typeof el.checkVisibility === "function" &&
            !el.checkVisibility()
          ) {
            return false;
          }
          el.scrollIntoView({ block: "center", inline: "center" });
          el.click();
          if (needFocus && typeof el.focus === "function") el.focus();
          return true;
        },
        { sel: selector, needFocus: focus }
      );
    } catch (_) {
      // 页面跳转/执行上下文销毁时按未命中处理，下一轮再试
      clicked = false;
    }
    if (clicked) return true;
    if (Date.now() < deadline) {
      await page.waitForTimeout(interval).catch(() => {});
    }
  } while (Date.now() < deadline);
  if (label) throw new Error(`未找到${label}：${selector}`);
  return false;
}

/**
 * 声明原创：部分账号/版本无入口或已默认处理，失败不影响后续发布。
 */
async function tryDeclareOriginal(page) {
  let clicked = false;
  try {
    clicked = await clickSphShadow(page, ".declare-original-checkbox .ant-checkbox-wrapper", {
      timeout: 3000,
    });
  } catch (_) {
    clicked = false;
  }
  if (!clicked) {
    console.log("声明原创：未找到勾选入口，跳过");
    return;
  }

  try {
    await clickSphShadow(
      page,
      ".weui-desktop-dialog__bd .protocol-text",
      { timeout: 2500 }
    );
    await page.waitForTimeout(300);
    const confirmed = await page.evaluate(() => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      if (!app || !app.shadowRoot) return false;
      const bodies = app.shadowRoot.querySelectorAll(
        ".weui-desktop-dialog__bd"
      );
      for (const body of bodies) {
        const dlg = body.closest(".weui-desktop-dialog") || body.parentElement;
        const btns = (dlg || body).querySelectorAll(
          "button.weui-desktop-btn_primary"
        );
        for (const btn of btns) {
          if (
            String(btn.textContent || "")
              .trim()
              .includes("声明原创")
          ) {
            btn.click();
            return true;
          }
        }
      }
      return false;
    });
    if (confirmed) await page.waitForTimeout(800);
  } catch (_) {
    /* 非首次账号或协议弹窗未出现 */
  }

  try {
    const checked = await clickSphShadow(
      page,
      ".declare-original-dialog .weui-desktop-dialog label.ant-checkbox-wrapper",
      { timeout: 3000 }
    );
    if (!checked) throw new Error("未出现");
    const ok = await clickSphShadow(
      page,
      ".declare-original-dialog .weui-desktop-dialog button.weui-desktop-btn_primary",
      { timeout: 3000 }
    );
    if (!ok) throw new Error("未出现");
  } catch (_) {
    console.log("声明原创：未出现后续确认框或已完成，跳过");
  }
}

/**
 * 视频号封面双槽位配置（2026-12 探针自 chunk-common.42df990e.js 实证）：
 * - 个人主页卡片 3:4（.vertical-cover-wrap）：竖屏与横屏视频均必有
 * - 分享卡片 4:3（.horizon-cover-wrap）：仅横屏视频（ratio > 1）出现，用于微信群/朋友圈转发卡片
 */
export const SPH_COVER_SLOTS = {
  vertical: {
    name: "个人主页卡片(3:4)",
    slotSelectors: [
      ".vertical-cover-wrap .edit-btn",
      ".vertical-cover-wrap",
      ".cover-preview-wrap",
    ],
    presenceSelectors: [".vertical-cover-wrap", ".cover-preview-wrap"],
    imgSelectors: [
      ".vertical-cover-wrap .vertical-img-size",
      ".cover-img-vertical",
      ".vertical-cover-wrap img",
    ],
    dialogRegexSource: "编辑封面|编辑个人主页卡片|个人主页卡片",
  },
  horizon: {
    name: "分享卡片(4:3)",
    slotSelectors: [".horizon-cover-wrap .edit-btn", ".horizon-cover-wrap"],
    presenceSelectors: [".horizon-cover-wrap"],
    imgSelectors: [
      ".horizon-cover-wrap .horizon-img-size",
      ".horizon-cover-wrap img",
    ],
    dialogRegexSource: "编辑分享卡片|分享卡片|编辑封面",
  },
};

/**
 * 决定横屏视频 4:3 分享卡片使用的源图路径：
 * 1) 显式传入的 shareCoverPath（且文件存在）
 * 2) 主封面同目录自动配对的 4:3 兄弟图（如 封面_3x4.png → 封面_4x3.png）
 * 3) 回退主封面 coverPath（后续由 normalizeCoverForUpload 归一到 1440×1080）
 */
export function resolveSphShareCoverPath(coverPath, explicitShareCoverPath = "") {
  const explicit = String(explicitShareCoverPath || "").trim();
  if (explicit && fs.existsSync(explicit)) {
    return explicit;
  }
  return resolveSiblingShareCover(coverPath);
}

/**
 * 等待指定封面槽位可见（用于判断横屏视频是否出现了 .horizon-cover-wrap）。
 */
async function waitSphCoverSlotVisible(page, presenceSelectors, timeoutMs = 3000) {
  const deadline = Date.now() + Math.max(timeoutMs, 0);
  do {
    const visible = await page
      .evaluate((sels) => {
        const app = document.querySelector("wujie-app.wujie_iframe");
        const root = app && app.shadowRoot;
        if (!root) return false;
        for (const sel of sels) {
          const el = root.querySelector(sel);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return true;
        }
        return false;
      }, presenceSelectors)
      .catch(() => false);
    if (visible) return true;
    if (Date.now() < deadline) {
      await page.waitForTimeout(500).catch(() => {});
    }
  } while (Date.now() < deadline);
  return false;
}

/**
 * 上传单个视频号封面槽位（3:4 个人主页卡片 或 4:3 分享卡片）：
 * 1) 记录槽位 img srcBefore
 * 2) 点击槽位；若弹出「使用此素材作为封面？」推荐气泡（.img-recommend-wrap），自动点「直接编辑」
 * 3) 等目标 .weui-desktop-dialog 打开 → 若有「上传封面」tab 则切换
 * 4) 优先在当前可见目标 dialog 内找图片 file input（避免 4:3 误注 3:4 残留 input）并 uploadFile
 * 5) 点「确定/确认/完成」（最多补点 4 次）→ 校验弹窗关闭 + img src 变化（或「封面已更新」toast）
 */
export async function uploadSphCoverSlot(page, slot, coverPath) {
  const srcBefore = await page.evaluate((imgSels) => {
    const app = document.querySelector("wujie-app.wujie_iframe");
    const root = app && app.shadowRoot;
    if (!root) return "";
    for (const sel of imgSels) {
      const img = root.querySelector(sel);
      if (img && img.src) return img.src;
    }
    return "";
  }, slot.imgSelectors);

  const isCoverDialogOpen = () =>
    page.evaluate((rxSource) => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return false;
      const rx = new RegExp(rxSource);
      for (const d of root.querySelectorAll(".weui-desktop-dialog")) {
        const t = (d.textContent || "").replace(/\s+/g, "");
        const r = d.getBoundingClientRect();
        if (rx.test(t) && r.width > 0) return true;
      }
      return false;
    }, slot.dialogRegexSource);

  const clickRecommendDirectEdit = () =>
    page.evaluate(() => {
      const norm = (t) => String(t || "").replace(/\s+/g, "").trim();
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return { clicked: false };
      for (const wrap of root.querySelectorAll(".img-recommend-wrap")) {
        const wr = wrap.getBoundingClientRect();
        if (wr.width <= 0 || wr.height <= 0) continue;
        if (typeof wrap.checkVisibility === "function" && !wrap.checkVisibility()) {
          continue;
        }
        const style = typeof getComputedStyle === "function" ? getComputedStyle(wrap) : null;
        if (style && (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0)) {
          continue;
        }
        const btn =
          wrap.querySelector(".btn-directly-edit") ||
          [...wrap.querySelectorAll("button,[role='button'],mp-button,a,div,span")].find(
            (el) => el.getBoundingClientRect().width > 0 && el.children.length <= 2 && norm(el.textContent) === "直接编辑"
          );
        if (!btn) continue;
        const target =
          (btn.querySelector && btn.querySelector("button, a")) ||
          (btn.shadowRoot && btn.shadowRoot.querySelector("button, a")) ||
          btn;
        target.click();
        const r = target.getBoundingClientRect();
        return {
          clicked: true,
          targetTag: target.tagName || "",
          btnHtml: String(btn.outerHTML || "").slice(0, 160),
          rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        };
      }
      return { clicked: false };
    });

  const dumpVisibleDialogs = () =>
    page.evaluate(() => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      const collect = (ctx, label) => {
        if (!ctx) return [];
        return [...ctx.querySelectorAll('.weui-desktop-dialog, [class*="dialog"]')]
          .filter((d) => {
            const r = d.getBoundingClientRect();
            return r.width > 50 && r.height > 50;
          })
          .slice(0, 6)
          .map((d) => ({
            ctx: label,
            cls: String(d.className || "").slice(0, 80),
            text: (d.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80),
          }));
      };
      return [...collect(root, "shadowRoot"), ...collect(document, "document")];
    });

  let dialogOpened = false;
  let lastClickFound = false;
  for (let attempt = 1; attempt <= 6 && !dialogOpened; attempt++) {
    lastClickFound = await page.evaluate((sels) => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return false;
      let slotEl = null;
      for (const sel of sels) {
        const found = root.querySelector(sel);
        if (found) {
          slotEl = found;
          break;
        }
      }
      if (!slotEl) return false;
      slotEl.scrollIntoView({ block: "center", inline: "center" });
      slotEl.click();
      return true;
    }, slot.slotSelectors);
    if (!lastClickFound) {
      if (attempt < 6) {
        await page.waitForTimeout(2000);
        continue;
      }
      throw new Error(`未找到视频号${slot.name}编辑入口（${slot.slotSelectors[0]}）`);
    }
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      await page.waitForTimeout(500);
      if (await isCoverDialogOpen().catch(() => false)) {
        dialogOpened = true;
        break;
      }
      const rec = await clickRecommendDirectEdit().catch(() => ({ clicked: false }));
      if (rec && rec.clicked) {
        console.log(
          `[sph] ${slot.name}检测到「使用此素材作为封面」推荐框，已点击「直接编辑」(${rec.targetTag})`
        );
        await page.waitForTimeout(800);
        if (await isCoverDialogOpen().catch(() => false)) {
          dialogOpened = true;
          break;
        }
        const dlgs = await dumpVisibleDialogs().catch(() => []);
        console.warn(
          `[sph] ${slot.name}点击「直接编辑」800ms 后弹窗仍未识别，btnHtml=${rec.btnHtml || ""}，可见弹窗=${JSON.stringify(dlgs)}`
        );
      }
    }
    if (!dialogOpened && attempt < 6) {
      console.warn(`[sph] ${slot.name}弹窗第 ${attempt} 次点击未弹出（视频可能仍在生成封面帧），重试`);
    }
  }
  if (!dialogOpened) {
    throw new Error(`等待视频号${slot.name}编辑弹窗超时（60s，可能视频仍在转码或页面改版）`);
  }
  await page.waitForTimeout(1200);

  // 切到「上传封面」tab（新版弹窗若无 tab 直接继续找图片 input）
  const tabbed = await page.evaluate((rxSource) => {
    const norm = (t) => String(t || "").replace(/\s+/g, "").trim();
    const app = document.querySelector("wujie-app.wujie_iframe");
    const root = app && app.shadowRoot;
    if (!root) return false;
    const rx = new RegExp(rxSource);
    const dlg = [...root.querySelectorAll(".weui-desktop-dialog")].find(
      (d) => rx.test((d.textContent || "").replace(/\s+/g, "")) && d.getBoundingClientRect().width > 0
    );
    if (!dlg) return false;
    for (const el of dlg.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || el.children.length > 2) continue;
      if (norm(el.textContent) === "上传封面") {
        el.click();
        return true;
      }
    }
    return false;
  }, slot.dialogRegexSource);
  if (!tabbed) {
    console.warn(`[sph] ${slot.name}弹窗内无「上传封面」tab（新版弹窗），直接找图片 input`);
  }
  await page.waitForTimeout(1200);

  // 优先在当前可见目标 dialog 内定位 file input，避免 4:3 误注入 3:4 残留 input
  const inputHandle = await page.evaluateHandle((rxSource) => {
    const app = document.querySelector("wujie-app.wujie_iframe");
    const root = app && app.shadowRoot;
    if (!root) return null;
    const rx = new RegExp(rxSource);
    const dlg = [...root.querySelectorAll(".weui-desktop-dialog")].find(
      (d) => rx.test((d.textContent || "").replace(/\s+/g, "")) && d.getBoundingClientRect().width > 0
    );
    const scope = dlg || root;
    return (
      scope.querySelector('.single-cover-uploader-wrap input[type="file"]') ||
      [...scope.querySelectorAll('input[type="file"]')].find((i) =>
        /image/.test(i.accept || "")
      ) ||
      root.querySelector('.single-cover-uploader-wrap input[type="file"]') ||
      [...root.querySelectorAll('input[type="file"]')].find((i) =>
        /image/.test(i.accept || "")
      ) ||
      null
    );
  }, slot.dialogRegexSource);
  const inputEl = inputHandle.asElement();
  if (!inputEl) throw new Error(`未找到视频号${slot.name}上传 file input`);
  await inputEl.uploadFile(path.resolve(coverPath));
  console.log(`[sph] ${slot.name}封面文件已注入上传区:`, coverPath);

  await page.waitForTimeout(5000);

  const clickConfirm = () =>
    page.evaluate((rxSource) => {
      const norm = (t) => String(t || "").replace(/\s+/g, "").trim();
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return { ok: false, reason: "no-shadow" };
      const rx = new RegExp(rxSource);
      const dlg = [...root.querySelectorAll(".weui-desktop-dialog")].find(
        (d) => rx.test((d.textContent || "").replace(/\s+/g, "")) && d.getBoundingClientRect().width > 0
      );
      if (!dlg) return { ok: false, reason: "no-dialog" };
      for (const label of ["确定", "确认", "完成"]) {
        for (const b of dlg.querySelectorAll(
          "button,.weui-desktop-btn,[role='button']"
        )) {
          const r = b.getBoundingClientRect();
          if (r.width > 0 && !b.disabled && norm(b.textContent) === label) {
            b.click();
            return { ok: true, label };
          }
        }
      }
      return { ok: false, reason: "no-确定/确认" };
    }, slot.dialogRegexSource);

  const confirmed = await clickConfirm();
  if (!confirmed.ok) {
    throw new Error(`视频号${slot.name}弹窗确认失败: ${confirmed.reason}`);
  }
  console.log(`[sph] ${slot.name}弹窗已点「${confirmed.label}」`);
  await page.waitForTimeout(3500);
  for (let i = 0; i < 4; i++) {
    const again = await clickConfirm();
    if (!again.ok) break;
    console.log(`[sph] ${slot.name}弹窗仍开，补点「${again.label}」(${i + 1})`);
    await page.waitForTimeout(3000);
  }

  const after = await page.evaluate(
    ({ imgSels, rxSource }) => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return { src: "", dialogOpen: false, toast: false };
      let src = "";
      for (const sel of imgSels) {
        const img = root.querySelector(sel);
        if (img && img.src) {
          src = img.src;
          break;
        }
      }
      const rx = new RegExp(rxSource);
      const dlg = [...root.querySelectorAll(".weui-desktop-dialog")].find(
        (d) => rx.test((d.textContent || "").replace(/\s+/g, "")) && d.getBoundingClientRect().width > 0
      );
      const toast =
        /封面已更新/.test(root.textContent || "") ||
        /封面已更新/.test(document.body.innerText || "");
      return { src, dialogOpen: !!dlg, toast };
    },
    { imgSels: slot.imgSelectors, rxSource: slot.dialogRegexSource }
  );

  const changed =
    (!!after.src && after.src !== srcBefore) ||
    (!after.dialogOpen && (after.toast || (!after.src && !srcBefore)));
  if (!changed) {
    throw new Error(
      `视频号${slot.name}设置后槽位图片未变化（src=${(after.src || "").slice(0, 120)}, 弹窗仍开=${after.dialogOpen}）`
    );
  }
  const cdn = /qpic|weixin|wechat|wx\.qq|qq\.com/.test(after.src || "");
  console.log(
    `[sph] ${slot.name}已设置并校验通过（src变化=${after.src !== srcBefore}, CDN=${cdn}, 弹窗已关=${!after.dialogOpen}）: ${after.src.slice(0, 120)}`
  );
  if (after.dialogOpen) {
    console.warn(`[sph] ⚠️ ${slot.name}弹窗未关闭，尝试 Esc 收敛`);
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(1000);
  }
}

/**
 * 视频号自定义封面（双槽位）：
 * 1) 必传「个人主页卡片(3:4)」：归一 1080×1440 jpg
 * 2) 横屏视频若出现「分享卡片(4:3)」（.horizon-cover-wrap），自动配对同目录 4:3 封面（无则复用主封面并归一 1440×1080）上传
 */
export async function uploadSphCustomCover(page, coverPath, explicitShareCoverPath = "") {
  if (!fs.existsSync(coverPath)) {
    throw new Error(`封面文件不存在: ${coverPath}`);
  }
  const verticalCoverPath = await normalizeCoverForUpload(coverPath);
  await uploadSphCoverSlot(page, SPH_COVER_SLOTS.vertical, verticalCoverPath);

  const hasHorizonSlot = await waitSphCoverSlotVisible(
    page,
    SPH_COVER_SLOTS.horizon.presenceSelectors,
    3000
  );
  if (!hasHorizonSlot) {
    console.log("[sph] 未检测到 4:3 分享卡片槽位（竖屏视频），跳过");
    return;
  }

  const shareRawPath = resolveSphShareCoverPath(coverPath, explicitShareCoverPath);
  if (shareRawPath !== coverPath) {
    console.log(`[sph] 检测到横屏 4:3 分享卡片槽位，匹配 4:3 封面: ${shareRawPath}`);
  } else {
    console.log("[sph] 检测到横屏 4:3 分享卡片槽位，未找到同目录 4:3 封面，复用主封面归一至 1440×1080");
  }
  const normalizedSharePath = await normalizeCoverForUpload(shareRawPath, {
    width: SHARE_COVER_TARGET_WIDTH,
    height: SHARE_COVER_TARGET_HEIGHT,
  });
  await uploadSphCoverSlot(page, SPH_COVER_SLOTS.horizon, normalizedSharePath);
}

/**
 * 视频号合集（2026-11 页面实测）：wujie 影子树内 .post-album-wrap →
 * 点 .post-album-display 展开 → .option-item .name 文本匹配 → 点击 →
 * 校验 .post-album-display .display-text 变为合集名。
 */
async function selectSphCollection(page, name) {
  const want = String(name).replace(/\s+/g, "");
  const step = (action) =>
    page.evaluate(
      (act, w) => {
        const norm = (t) => String(t || "").replace(/\s+/g, "");
        const root = document.querySelector("wujie-app.wujie_iframe")?.shadowRoot;
        if (!root) return { ok: false, reason: "no-shadow" };
        const wrap = root.querySelector(".post-album-wrap");
        if (!wrap) return { ok: false, reason: "no-album-wrap" };
        const shown = norm((wrap.querySelector(".display-text") || wrap.querySelector(".post-album-display"))?.textContent);
        const disp = norm(wrap.querySelector(".post-album-display")?.textContent);
        if (act === "read") return { ok: shown === w || (disp.includes(w) && !/选择合集/.test(disp)), shown: shown || disp };
        if (act === "open") {
          const d = wrap.querySelector(".post-album-display") || wrap;
          d.scrollIntoView({ block: "center" });
          const r = d.getBoundingClientRect();
          return { ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
        const names = [];
        for (const it of wrap.querySelectorAll(".option-item")) {
          const n = norm(it.querySelector(".name")?.textContent);
          names.push(n);
          if (n === w) {
            const t = it.querySelector(".name") || it.querySelector(".item") || it;
            if (act === "domclick") {
              // 鼠标坐标点击偶尔不生效（2026-11-19 第7集连续3次），直接派发点击事件兜底
              for (const el of [it, t]) {
                for (const type of ["mousedown", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true }));
              }
              return { ok: true };
            }
            t.scrollIntoView({ block: "center" });
            const r = t.getBoundingClientRect();
            return { ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
        }
        return { ok: false, reason: "not-found", names };
      },
      action,
      want
    );

  if ((await step("read")).ok) return;
  let chk = { ok: false, shown: "" };
  for (let attempt = 1; attempt <= 3 && !chk.ok; attempt++) {
    // 下拉偶尔点开即收起：最多重试 3 轮（开 → 选 → 校验）
    const op = await step("open");
    if (op.ok) { await page.waitForTimeout(400); await page.mouse.click(op.x, op.y); }
    let res = { ok: false, reason: "list-not-loaded" };
    for (let i = 0; i < 20 && !res.ok; i++) {
      await page.waitForTimeout(500);
      res = await step("pick");
    }
    if (!res.ok) {
      if (attempt === 3) throw new Error(`视频号合集「${name}」未选上（${res.reason}${res.names ? "，现有: " + res.names.join("/") : ""}）`);
      continue;
    }
    await page.mouse.click(res.x, res.y);
    for (let i = 0; i < 6 && !chk.ok; i++) {
      await page.waitForTimeout(500);
      chk = await step("read");
    }
    if (!chk.ok) {
      const dc = await step("domclick");
      if (dc.ok) console.log("[sph] 鼠标没选上合集，改用页面内点击");
      for (let i = 0; i < 6 && !chk.ok; i++) {
        await page.waitForTimeout(500);
        chk = await step("read");
      }
    }
    if (!chk.ok) console.log(`[sph] 合集第${attempt}次未选上，显示「${chk.shown}」，重试`);
  }
  if (!chk.ok) throw new Error(`视频号合集选择后显示为「${chk.shown}」，不是「${name}」`);
  console.log(`[sph] 已选择合集: ${name}`);
}

/**
 * 选择视频号「视频标注」（.post-with-mark-tag）。
 * 自行拍摄时间/地点、转载来源为平台选填，本轮只点主选项。
 */
async function applySphCreativeStatement(page, value) {
  if (isCreativeStatementNone(value)) return;
  const label = resolveSphCreativeStatementLabel(value);
  if (!label || label === "无标注" || label === "无需标注") return;

  const opened = await page.evaluate(() => {
    const app = document.querySelector("wujie-app.wujie_iframe");
    const root = app && app.shadowRoot;
    if (!root) return false;
    const trigger = root.querySelector(".post-with-mark-tag .select-display");
    if (!trigger) return false;
    trigger.click();
    return true;
  });
  if (!opened) {
    console.log("视频标注：未找到入口，跳过");
    return;
  }

  await page.waitForTimeout(300);
  const clicked = await page.evaluate((expected) => {
    const app = document.querySelector("wujie-app.wujie_iframe");
    const root = app && app.shadowRoot;
    if (!root) return false;
    const options = Array.from(root.querySelectorAll(".mark-tag-option"));
    const target = options.find((item) => {
      const main = item.querySelector(".option-main");
      return String((main && main.textContent) || "").trim() === expected;
    });
    if (!target) return false;
    target.click();
    return true;
  }, label);
  if (!clicked) {
    console.warn(`视频标注：未找到选项「${label}」，跳过`);
    return;
  }
  console.log(`[sph][mark-tag] 已选择：${label}`);
  await page.waitForTimeout(400);
}

async function clickSphDraftButton(page) {
  // 用实时查询点击：此前的 ElementHandle.click 在影子树重渲染瞬间会拿到
  // 已分离节点，报 not clickable 直接中断发布（e2e 实测）
  await clickSphShadow(page, ".form-btns>div:first-child button", {
    timeout: WAIT_SELECTOR_APPEAR_MS,
    label: "视频号保存草稿按钮",
  });
  await page.waitForTimeout(1000);
}

/**
 * 读取发表页当前「可见」弹窗/toast 的文本。
 * 视频号保存成功的 toast 文案是「已保存」（绿色对勾，存活约 2-3 秒）；
 * 页面里还常驻着 display 之外的隐藏模板（如「将此次编辑保留？」确认框），
 * 只看 computed display/visibility 会把模板当真——必须用 checkVisibility。
 * @returns {Promise<string[]>} 当前可见的弹窗/toast 文本列表（可能多个并存）
 */
async function readVisibleSphDialogTexts(page) {
  try {
    return await page.evaluate(() => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      const root = app && app.shadowRoot;
      if (!root) return [];
      const nodes = root.querySelectorAll(
        '[class*="toast"], [class*="Toast"], [class*="dialog"], [class*="Dialog"], [class*="tips"]'
      );
      const out = [];
      for (const d of nodes) {
        let visible = false;
        try {
          visible =
            typeof d.checkVisibility === "function"
              ? d.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
              : d.getClientRects().length > 0;
        } catch (_) {
          visible = false;
        }
        if (!visible) continue;
        // 模板节点可能通过 checkVisibility（如常驻包装层）但实际不占渲染面积：
        // 再要求有真实尺寸且落在视口内，排除离屏/零尺寸的隐藏模板
        const rect = d.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) continue;
        if (
          rect.right <= 0 ||
          rect.bottom <= 0 ||
          rect.left >= window.innerWidth ||
          rect.top >= window.innerHeight
        ) {
          continue;
        }
        const t = String(d.textContent || "").replace(/\s+/g, " ").trim();
        if (t) out.push(t.slice(0, 120));
        if (out.length >= 5) break;
      }
      return out;
    });
  } catch (_) {
    return [];
  }
}

async function clickSphPublishButton(page) {
  await clickSphShadow(page, ".form-btns>div:last-child button", {
    timeout: WAIT_SELECTOR_APPEAR_MS,
    label: "视频号发布按钮",
  });
  await page.waitForTimeout(1000);
}

async function waitSphUploadProcessing(page) {
  await pollPageUntil(
    page,
    () => {
      const app = document.querySelector("wujie-app.wujie_iframe");
      if (!app || !app.shadowRoot) return false;
      const tag = app.shadowRoot.querySelector(".tag-inner");
      return !!(tag && tag.textContent.trim() === "删除");
    },
    WAIT_UPLOAD_PROCESSING_MS,
    2000,
    "等待视频处理超时（未出现「删除」标签）"
  );
  // 「删除」标签出现后，大视频（80MB+）后台仍需数秒至数十秒完成转码抽帧，期间发表/封面按钮置灰；
  // 额外等待发表按钮解除 disabled（最多 60s，未解除不阻断，交给后续步骤重试）
  const readyDeadline = Date.now() + 60000;
  while (Date.now() < readyDeadline) {
    const ready = await page
      .evaluate(() => {
        const root = document.querySelector("wujie-app.wujie_iframe")?.shadowRoot;
        if (!root) return false;
        const btn = root.querySelector(".form-btns>div:last-child button");
        if (!btn) return false;
        const cls = String(btn.className || "");
        return !btn.disabled && btn.getAttribute("aria-disabled") !== "true" && !/disabled/i.test(cls);
      })
      .catch(() => false);
    if (ready) break;
    await page.waitForTimeout(1500).catch(() => {});
  }
  await page.waitForTimeout(1500);
}

async function fallbackLinkFailureToDraft(page, data, window, event, error) {
  const detail =
    (error && error.message) ||
    (typeof error === "string" ? error : String(error));
  try {
    // 链接在表单前半段填写；失败时仍需等待视频处理完成后才能可靠保存草稿。
    await waitSphUploadProcessing(page);
    await clickSphDraftButton(page);
    event.reply("puppeteerFile-done", {
      ...data,
      status: true,
      outcome: "draft_saved",
      publishMode: "draft",
      publishToDraft: true,
      needsAttention: true,
      failureStage: "video_link",
      message: `视频号链接添加失败，视频已保存为草稿：${detail}`,
    });
    maybeClosePublishWindow({ ...data, closeWindowAfterPublish: true }, window);
    return true;
  } catch (draftError) {
    const draftDetail =
      (draftError && draftError.message) || String(draftError || "未知错误");
    throw new Error(
      `视频号链接添加失败：${detail}；保存草稿也失败：${draftDetail}`
    );
  }
}

export default async function (page, data, window, event, onFinish) {
  if (data.data && Array.isArray(data.data.images) && data.data.images.length) {
    const { default: sphImagePost } = await import("./sphImages.js");
    return sphImagePost(page, data, window, event);
  }
  const isDraftMode =
    data.publishMode === "draft" || data.publishToDraft === true;

  console.log(data);
  await page.waitForTimeout(1000 * 5);
  try {
    const sel = 'wujie-app.wujie_iframe >>> input[type="file"]';

    // `>>>` 穿透在隐藏窗口里时灵时不灵，且 wujie 微前端偶发首次白屏未挂载；
    // 分 3 轮 × 25s 直接查 shadowRoot，前两轮未挂载时自动刷新页面恢复，避免白屏死等 5 分钟
    let uploadInput = null;
    for (let round = 1; round <= 3 && !uploadInput; round++) {
      for (let i = 0; i < 25 && !uploadInput; i++) {
        const h = await page
          .evaluateHandle(() => {
            const root = document.querySelector("wujie-app.wujie_iframe")?.shadowRoot;
            if (!root) return null;
            const ins = [...root.querySelectorAll('input[type="file"]')];
            return ins.find((x) => /video/.test(x.accept || "")) || ins[0] || null;
          })
          .catch(() => null);
        uploadInput = h && h.asElement ? h.asElement() : null;
        if (!uploadInput) await page.waitForTimeout(1000);
      }
      if (!uploadInput && round < 3) {
        console.warn(`[sph] wujie 发布页第 ${round} 轮未挂载上传控件，自动刷新页面重试`);
        await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
        await page.waitForTimeout(4000);
      }
    }
    if (uploadInput) console.log("[sph] 已在 wujie 影子树内找到视频上传 input");
    else
      uploadInput = await page.waitForSelector(sel, {
        timeout: 60000,
      });
    if (!uploadInput) throw new Error("上传 input 不存在");
    await uploadInput.uploadFile(path.resolve(data.filePath));
    await uploadInput.evaluate((el) => {
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  } catch (err) {
    console.error("❌ 文件上传失败:", err);
    // 上传失败必须阻断：文件没进上传区还继续填表点发表，会发出残缺作品（PR #52）
    await replyPublishFailure({
      page,
      data,
      window,
      event,
      message: `视频号视频上传失败: ${(err && err.message) || String(err)}`,
      closeWindow: true,
    });
    return;
  }

  try {
    const text = buildPlatformVideoText("视频号", data.data);
    const isMac = process.platform === "darwin";

    /** 实时查询影子树里的输入字段内容（editor 读 textContent，input 读 value） */
    const readSphField = (sel, isValue) =>
      page.evaluate(
        ({ sel, isValue }) => {
          const app = document.querySelector("wujie-app.wujie_iframe");
          if (!app || !app.shadowRoot) return "";
          const el = app.shadowRoot.querySelector(sel);
          if (!el) return "";
          return isValue
            ? String(el.value || "")
            : String(el.textContent || el.innerText || "");
        },
        { sel, isValue }
      );
    const clearAndType = async () => {
      // 清掉旧内容再输入：视频号简介为「简介+标签」拼接，助手页若恢复上次草稿，
      // 不清空会把新内容追加成双份。wujie 影子树里 selection API 不可靠，用键盘全选。
      await page.keyboard.down(isMac ? "Meta" : "Control");
      await page.keyboard.press("a");
      await page.keyboard.up(isMac ? "Meta" : "Control");
      await page.keyboard.press("Backspace");
    };

    // 简介编辑器：点击聚焦后键盘输入，回读校验未生效则重试
    // （wujie 重渲染会让 ElementHandle/焦点静默失效，键盘输入落空且无报错——e2e 实测）
    const DESC_SEL = ".post-desc-box .input-editor";
    let descOk = false;
    for (let attempt = 1; attempt <= 3 && !descOk; attempt++) {
      await clickSphShadow(page, DESC_SEL, { timeout: 5000, focus: true });
      await clearAndType();
      if (text.description) {
        await page.keyboard.type(text.description, { delay: 50 });
      }
      await page.waitForTimeout(300);
      descOk = matchesHead(await readSphField(DESC_SEL, false), text.description);
      if (!descOk && attempt < 3) {
        console.warn(`[sph] 简介第 ${attempt} 次输入未生效，重输`);
      }
    }
    if (!descOk) {
      throw new Error(
        `描述未写入（期望含「${head(text.description)}」，回读校验失败）`
      );
    }

    const shortTitle = text.shortTitle;
    if (shortTitle) {
      const sel2 =
        'input[placeholder="填写短标题有机会获得更多流量"]';
      let newBt = shortTitle.replace(/[，。、\/,;:!?'"()\[\]{}<>]/g, " ");
      let btOk = false;
      for (let attempt = 1; attempt <= 3 && !btOk; attempt++) {
        await clickSphShadow(page, sel2, { timeout: 5000, focus: true });
        await clearAndType();
        await page.keyboard.type(newBt, { delay: 50 });
        await page.waitForTimeout(300);
        btOk = matchesHead(await readSphField(sel2, true), newBt);
        if (!btOk && attempt < 3) {
          console.warn(`[sph] 短标题第 ${attempt} 次输入未生效，重输`);
        }
      }
      if (!btOk) {
        throw new Error(
          `短标题未写入（期望含「${head(newBt)}」，回读校验失败）`
        );
      }
    } else {
      console.log("视频号短标题未填写，跳过");
    }
  } catch (err) {
    console.error("❌ 输入失败:", err);
    // 输入失败必须阻断：带空描述存草稿/发布会产出残缺作品（PR #52）
    await replyPublishFailure({
      page,
      data,
      window,
      event,
      message: `视频号描述/短标题填写失败: ${(err && err.message) || String(err)}`,
      closeWindow: true,
    });
    return;
  }

  try {
    const link = resolveVideoLinkOption("视频号", data.publishOptions);
    if (link && link.enabled === true) {
      try {
        const selectedLink = await attachSphVideoLink(page, link);
        console.log(
          `[sph][link] 已添加 ${selectedLink.type} ${selectedLink.value}: ${
            selectedLink.label || ""
          }`
        );
      } catch (linkError) {
        console.error("[sph][link] 添加链接失败:", linkError);
        const handled = await fallbackLinkFailureToDraft(
          page,
          data,
          window,
          event,
          linkError
        );
        if (handled) return;
      }
    }

    try {
      await applySphCreativeStatement(
        page,
        data.data && data.data.creativeStatement
      );
    } catch (markError) {
      console.warn(
        "视频标注选择未完成:",
        markError && markError.message ? markError.message : markError
      );
    }

    await tryDeclareOriginal(page);
    await waitSphUploadProcessing(page);

    // 自定义封面：仅当传入 coverPath；失败抛错中止本次发布
    // （封面是缩略图点击的命脉，不允许静默跳过——与抖音流程同策略）
    const coverPath = data.data && data.data.coverPath;
    const shareCoverPath = data.data && data.data.shareCoverPath;
    if (coverPath) {
      await uploadSphCustomCover(page, coverPath, shareCoverPath);
    }

    // 合集：按名称选择（合集需事先在视频号后台建好）；选不上抛错中止，避免作品落到合集外
    const collection = data.data && data.data.collection;
    if (collection) {
      await selectSphCollection(page, collection);
    }

    // 所有表单项（包括商品）完成后，草稿和发布只能二选一执行。
    const urlBefore = readPageUrl(page);
    if (isDraftMode) await clickSphDraftButton(page);
    else await clickSphPublishButton(page);
    console.log(
      isDraftMode ? "✅ 视频号视频已保存草稿" : "✅ 视频号视频上传成功"
    );
    // 视频号存草稿不跳转，成功 toast 文案固定为「已保存」（e2e 截图实证），
    // 但渲染位置在 wujie 影子树/内部容器里且类名未知——点击后 6 秒内用
    // 全量文本轮询捕捉（模板噪音已核对不含「已保存」），同时盯可见弹窗：
    // 强拒绝（保存失败/网络异常）抛错走重试；校验提示（请先选择等）重试无用，
    // 归 needs_attention 人工处理
    const extraPayload = {};
    let draftVerdictOverride;
    if (isDraftMode) {
      let toastVerified = false;
      let rejectText = "";
      const deadline = Date.now() + 6000;
      do {
        try {
          const visible = await readVisibleSphDialogTexts(page);
          // 「将此次编辑保留?」「删除后需重新上传」为常驻隐藏模板（保存成功后仍会误捕），排除
          const bad = visible.find((t) => !/将此次编辑保留|删除后需重新上传/.test(t));
          if (bad) {
            rejectText = bad;
            break;
          }
        } catch (_) {
          /* 页面跳转中，下一轮再试 */
        }
        try {
          const text = await readPageText(page);
          if (/已保存|保存成功|草稿已保存/.test(text)) {
            toastVerified = true;
            break;
          }
        } catch (_) {
          /* 下一轮再试 */
        }
        if (Date.now() < deadline) {
          await page.waitForTimeout(500).catch(() => {});
        }
      } while (Date.now() < deadline);
      if (rejectText) {
        if (/请(?:先)?(?:填写|输入|选择|上传|勾选|设置|完善)|不能为空|必填/.test(rejectText)) {
          draftVerdictOverride = {
            outcome: "unverified",
            evidence: `平台提示「${rejectText.slice(0, 40)}」，请检查表单后重试`,
          };
        } else {
          throw new Error(`保存草稿被平台拒绝：${rejectText}`);
        }
      } else {
        draftVerdictOverride = toastVerified
          ? { outcome: "verified", evidence: "发表页出现「已保存」提示" }
          : {
              outcome: "unverified",
              evidence: "未见保存成功提示（视频号存草稿无跳转，无法进一步核对）",
            };
      }
    }
    await replyPublishOutcome({
      page,
      data,
      window,
      event,
      urlBefore,
      isDraftMode,
      successMessage: isDraftMode ? "保存草稿成功" : "上传成功",
      extraPayload,
      draftVerdictOverride,
    });
  } catch (err) {
    const detail =
      (err && err.message) || (typeof err === "string" ? err : String(err));
    console.error("❌ 视频号发布失败:", err);
    // 失败瞬间截图留证（登录过期 / 风控弹窗 / 元素改版都能一眼看出）
    await replyPublishFailure({
      page,
      data,
      window,
      event,
      message:
        detail && detail.length > 400
          ? `${detail.slice(0, 400)}…`
          : detail || "上传失败",
      closeWindow: true,
    });
  }
}
