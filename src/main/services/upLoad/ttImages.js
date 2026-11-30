/**
 * 头条图文：以「微头条」发布（mp.toutiao.com/profile_v4/weitoutiao/publish）。
 * 流程：点「图片」→ 面板里鼠标点「本地上传」（DOM click / 直接 uploadFile 都不触发）→ 文件选择框交图片
 *       → 等「已上传 N 张」→ 点「确定」→ 正文写标题+简介+话题 → 存草稿/发布。
 * 微头条没有背景音乐；合集不支持，传了会在结果里提示。
 */
import { readPageUrl, replyPublishFailure, replyPublishOutcome } from "./publishOutcome.js";
import { buildPlatformVideoText } from "../../../shared/videoMetadata.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function centerOf(page, text, tags = "button,div,span") {
  return page.evaluate(
    (t, sel) => {
      const e = [...document.querySelectorAll(sel)]
        .filter((x) => (x.innerText || "").trim() === t && x.offsetParent !== null)
        .sort((a, b) => a.children.length - b.children.length)[0];
      if (!e) return null;
      e.scrollIntoView({ block: "center" });
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    text,
    tags
  );
}

async function mouseClickText(page, text, tags) {
  const pt = await centerOf(page, text, tags);
  if (!pt) return false;
  await page.mouse.click(pt.x, pt.y);
  return true;
}

export function composeTtImageText({ title, description, tags } = {}) {
  const parts = [String(title || "").trim(), String(description || "").trim()].filter(Boolean);
  const tagLine = (tags || [])
    .map((t) => String(t).replace(/^#/, "").trim())
    .filter(Boolean)
    .map((t) => `#${t}#`)
    .join(" ");
  if (tagLine) parts.push(tagLine);
  return parts.join("\n");
}

export default async function ttImagePost(page, data, window, event) {
  const isDraftMode = data.publishMode === "draft" || data.publishToDraft === true;
  const submitText = isDraftMode ? "存草稿" : "发布";
  const images = (data.data && data.data.images) || [];
  const warnings = [];
  try {
    await page.waitForSelector(".ProseMirror", { timeout: 60000 });
    await sleep(1500);
    // 关掉「添加位置」之类的引导气泡
    await page.evaluate(() => {
      const e = [...document.querySelectorAll("*")].find((x) => (x.innerText || "").trim() === "我知道了" && x.offsetParent);
      if (e) e.click();
    });

    // 头条会在本地恢复上次没发出去的微头条（图片+正文），先清空，避免把旧内容一起发出去
    // 注意：page.evaluate 里不能写 async 函数（打包后会引用页面里不存在的辅助函数）
    let leftover = 0;
    for (let i = 0; i < 40; i++) {
      const removed = await page.evaluate(() => {
        const btn = document.querySelector(".upload-list .image-remove-btn");
        if (!btn) return false;
        btn.click();
        return true;
      });
      if (!removed) break;
      leftover++;
      await sleep(250);
    }
    await page.evaluate(() => document.querySelector(".ProseMirror").focus());
    await page.keyboard.down("Meta");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Meta");
    await page.keyboard.press("Backspace");
    if (leftover) console.log(`[tt-images] 已清掉上次残留的 ${leftover} 张图片和正文`);
    await sleep(800);

    // 「图片」入口用元素自身 click（鼠标坐标常被「添加位置」引导气泡挡住）；探测验证可打开上传面板
    const openedPanel = await page.evaluate(() => {
      const e = [...document.querySelectorAll("*")]
        .filter((x) => (x.innerText || "").trim() === "图片" && x.children.length <= 2 && x.offsetParent)
        .pop();
      if (!e) return false;
      e.click();
      return true;
    });
    if (!openedPanel) throw new Error("未找到「图片」入口");
    await page.waitForFunction(
      () => [...document.querySelectorAll("button,div,span")].some((x) => (x.innerText || "").trim() === "本地上传" && x.offsetParent),
      { timeout: 20000 }
    );
    await sleep(800);
    const pt = await centerOf(page, "本地上传");
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 20000 }), page.mouse.click(pt.x, pt.y)]);
    await chooser.accept(images);
    await page.waitForFunction(
      (n) => new RegExp(`已上传\\s*${n}\\s*张`).test(document.body.innerText || ""),
      { timeout: 180000, polling: 1000 },
      images.length
    );
    console.log(`[tt-images] 已上传 ${images.length} 张图片`);
    await sleep(1000);
    if (!(await mouseClickText(page, "确定", "button"))) throw new Error("未找到图片面板的「确定」");
    await sleep(2500);

    const meta = buildPlatformVideoText("头条", data.data);
    const text = composeTtImageText({
      title: meta.title || data.data.title,
      description: meta.description || data.data.description,
      tags: data.data.tags,
    });
    await page.evaluate(() => {
      const ed = document.querySelector(".ProseMirror");
      ed.focus();
    });
    await page.keyboard.type(text, { delay: 5 });
    await sleep(800);
    const landed = await page.evaluate(() => (document.querySelector(".ProseMirror").innerText || "").replace(/\s+/g, ""));
    const head = String(meta.title || data.data.title || "").replace(/\s+/g, "").slice(0, 10);
    if (head && !landed.includes(head)) throw new Error("头条正文填写失败：编辑器里没有标题文字");
    console.log(`[tt-images] 正文已填写（${landed.length} 字）`);

    if (data.data && data.data.collection) warnings.push(`微头条不支持合集，未加入「${data.data.collection}」`);
    if (data.data && data.data.music) warnings.push("微头条不支持背景音乐，已忽略");

    const urlBefore = readPageUrl(page);
    const btnState = await page.evaluate((t) => {
      const b = [...document.querySelectorAll("button")].find((x) => (x.innerText || "").trim() === t && x.offsetParent);
      return b ? { disabled: b.disabled, cls: String(b.className).slice(0, 80) } : null;
    }, submitText);
    console.log("[tt-images] 提交按钮状态：", JSON.stringify(btnState));
    // 提交用按钮自身 click：2026-11-30 实测鼠标坐标点击「发布」不触发提交，DOM click 立即提示「发布成功！」
    const submitVia = await page.evaluate((t) => {
      const b = [...document.querySelectorAll("button")].find((x) => (x.innerText || "").trim() === t && x.offsetParent);
      if (!b) return "";
      b.scrollIntoView({ block: "center" });
      b.click();
      return "dom-click";
    }, submitText);
    if (!submitVia) throw new Error(`未找到${submitText}按钮`);
    console.log(isDraftMode ? "✅ 头条微头条已点击存草稿" : "✅ 头条微头条已触发发布");
    // 点击后观察最多 30 秒：出现确认框就点确认；出现「发布成功」或编辑器被清空即视为已发出
    if (!isDraftMode) {
      let lastHint = "";
      for (let i = 0; i < 15; i++) {
        await sleep(2000);
        const st = await page
          .evaluate(() => {
            const vis = (e) => e && e.offsetParent !== null;
            const confirm = [...document.querySelectorAll("button")].find(
              (b) => vis(b) && /^(确定|确认|确认发布|继续发布|仍要发布|发布)$/.test((b.innerText || "").trim()) && b.closest("[class*=modal],[class*=dialog],[role=dialog]")
            );
            let clicked = "";
            if (confirm) {
              clicked = confirm.innerText.trim();
              confirm.click();
            }
            const toasts = [...document.querySelectorAll("[class*=toast],[class*=message],[class*=Message],[class*=notice],[role=alert]")]
              .filter(vis)
              .map((e) => (e.innerText || "").trim())
              .filter(Boolean)
              .join(" / ")
              .slice(0, 200);
            const imgs = document.querySelectorAll(".upload-list .img-box-item").length;
            const text = ((document.querySelector(".ProseMirror") || {}).innerText || "").replace(/\s+/g, "").length;
            return { clicked, toasts, imgs, text, url: location.href, body: (document.body.innerText || "").includes("发布成功") };
          })
          .catch(() => null);
        if (!st) break;
        const hint = JSON.stringify(st);
        if (hint !== lastHint) console.log("[tt-images] 发布后页面：", hint);
        lastHint = hint;
        if (st.body || st.url !== urlBefore || (st.imgs === 0 && st.text === 0)) {
          console.log("[tt-images] 已确认发出（成功提示/跳转/编辑器已清空）");
          break;
        }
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
      extraPayload: warnings.length ? { warnings } : {},
    });
  } catch (e) {
    const detail = (e && e.message) || String(e);
    await replyPublishFailure({ page, data, window, event, message: detail.length > 200 ? `${detail.slice(0, 200)}…` : detail });
    console.error("❌ 头条图文发布失败", e);
  }
}
