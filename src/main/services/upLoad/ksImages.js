/**
 * 快手图文发布（--images）。页面：cp.kuaishou.com/article/publish/video?tabType=2
 *
 * 流程：点「上传图片」→ 文件选择框交图片（直接给 input.uploadFile 不触发上传）
 *       → 填描述（复用视频页的 fillKsDescription）→ 选背景音乐 → 选合集 → 发布/取消。
 * 快手网页端没有草稿箱：draft 模式点「取消」，用于无副作用的整链路演练。
 */
import { selectCollectionByText } from "./collectionPicker.js";
import { readPageUrl, replyPublishFailure, replyPublishOutcome } from "./publishOutcome.js";
import { buildPlatformVideoText } from "../../../shared/videoMetadata.js";
import { pickMusicFromDrawer, parseMusicSpec } from "./imageMusic.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickByText(page, selectorScope, text) {
  return page.evaluate(
    (scope, t) => {
      const root = scope ? document.querySelector(scope) : document;
      if (!root) return false;
      const el = [...root.querySelectorAll("button,div,span,a")]
        .filter((e) => (e.innerText || "").trim() === t && e.offsetParent !== null)
        .sort((a, b) => a.children.length - b.children.length)[0];
      if (!el) return false;
      el.scrollIntoView({ block: "center" });
      el.click();
      return true;
    },
    selectorScope,
    text
  );
}

async function uploadKsImages(page, images) {
  // 上次没发出去的图集会提示「是否继续编辑」：放弃，避免带出旧内容
  await sleep(2000);
  const discarded = await page.evaluate(() => {
    if (!(document.body.innerText || "").includes("还有上次未发布的图集")) return false;
    const el = [...document.querySelectorAll("button,div,span")].find(
      (e) => (e.innerText || "").trim() === "放弃" && e.offsetParent !== null && e.children.length <= 1
    );
    if (!el) return false;
    el.click();
    return true;
  });
  if (discarded) {
    console.log("[ks-images] 已放弃上次未发布的图集");
    await sleep(1500);
  }
  const btn = await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].find(
        (e) => (e.innerText || "").trim() === "上传图片" && e.offsetParent !== null
      ),
    { timeout: 60000 }
  );
  const [chooser] = await Promise.all([
    page.waitForFileChooser({ timeout: 20000 }),
    btn.asElement().click(),
  ]);
  await chooser.accept(images);
  // 等进入编辑表单并显示 N/31
  await page.waitForFunction(
    (n) => {
      const t = document.body.innerText || "";
      return t.includes("作品描述") && new RegExp(`(^|\\D)${n}/31`).test(t);
    },
    { timeout: 120000, polling: 1000 },
    images.length
  );
}

export default async function ksImagePost(page, data, window, event) {
  const isDraftMode = data.publishMode === "draft" || data.publishToDraft === true;
  const submitText = isDraftMode ? "取消" : "发布";
  const images = (data.data && data.data.images) || [];
  const warnings = [];
  try {
    if (images.length > 31) throw new Error(`快手图文最多 31 张，本次 ${images.length} 张`);
    await uploadKsImages(page, images);
    console.log(`[ks-images] 已上传 ${images.length} 张图片`);

    // 描述：与视频同一个编辑器，复用回读校验逻辑（动态 import 避免循环依赖）
    const { fillKsDescription, composeKsFillText } = await import("./ks.js");
    const text = buildPlatformVideoText("快手", data.data);
    await fillKsDescription(page, composeKsFillText(text));

    // 背景音乐：找不到不阻断，结果里提示
    const music = parseMusicSpec(data.data.music);
    console.log("[ks-images] 背景音乐：", music ? `${music.title}｜${music.artist}` : "（未指定）");
    if (music) {
      const opened = await clickByText(page, null, "添加音乐");
      if (!opened) throw new Error("未找到「添加音乐」入口");
      await page.waitForSelector(".ant-drawer-open input[placeholder*='搜索音乐']", { timeout: 15000 });
      const picked = await pickMusicFromDrawer(page, {
        drawer: ".ant-drawer-open",
        search: ".ant-drawer-open input[placeholder*='搜索音乐']",
        music,
        addText: "添加",
      });
      if (!picked.ok) {
        warnings.push(`快手背景音乐未添加：${picked.reason}`);
        console.warn("[ks-images]", warnings[warnings.length - 1]);
        await page.keyboard.press("Escape").catch(() => {});
        const close = await page.$(".ant-drawer-open .ant-drawer-close");
        if (close) await close.click().catch(() => {});
      } else {
        console.log(`[ks-images] 已选音乐：${picked.title}｜${picked.artist}`);
      }
      await sleep(800);
      // 抽屉若还开着就关掉，再回读表单确认音乐已挂上（抽屉外的页面文字里出现歌名）
      await page.evaluate(() => {
        const c = document.querySelector(".ant-drawer-open .ant-drawer-close");
        if (c) c.click();
      });
      await sleep(800);
      if (picked.ok) {
        const shown = await page.evaluate((t) => {
          const norm = (x) => String(x || "").replace(/\s+/g, "");
          const main = [...document.body.children].map((e) => (e.closest(".ant-drawer") ? "" : e.innerText)).join("\n");
          return norm(main).includes(norm(t));
        }, picked.title);
        console.log(`[ks-images] 回读表单音乐：${shown ? "已显示" : "未显示"}`);
        if (!shown) warnings.push(`快手背景音乐可能未挂上：表单里没有显示「${picked.title}」`);
      }
    }

    // 合集：快手合集按作品类型分开，视频合集选不进图文（弹层为空）。选不上不阻断，结果里提示
    if (data.data && data.data.collection) {
      try {
        await selectCollectionByText(page, data.data.collection, "ks");
      } catch (e) {
        warnings.push(`快手图文未加入合集「${data.data.collection}」：${(e && e.message) || e}`);
        console.warn("[ks-images]", warnings[warnings.length - 1]);
        await page.keyboard.press("Escape").catch(() => {});
        await sleep(500);
      }
    }

    const urlBefore = readPageUrl(page);
    const clicked = await page.evaluate((t) => {
      const box = document.querySelector("[class*='section-form-btns']");
      if (!box) return { ok: false, reason: "no-btns" };
      const btn = [...box.querySelectorAll("div,button")].find(
        (e) => (e.innerText || "").replace(/\s+/g, "") === t && e.children.length <= 1
      );
      if (!btn) return { ok: false, reason: "no-match" };
      btn.click();
      return { ok: true };
    }, submitText);
    if (!clicked.ok) throw new Error(`未找到${submitText}按钮(${clicked.reason})`);
    console.log(isDraftMode ? "✅ 快手图文已点击取消（演练）" : "✅ 快手图文已触发发布");
    await replyPublishOutcome({
      page,
      data,
      window,
      event,
      urlBefore,
      isDraftMode,
      successMessage: isDraftMode ? "已点击取消（快手网页端无草稿箱，图文演练未发出）" : "上传成功",
      extraPayload: {
        ...(isDraftMode ? { draftUnverified: true } : {}),
        ...(warnings.length ? { warnings } : {}),
      },
    });
  } catch (e) {
    const detail = (e && e.message) || String(e);
    await replyPublishFailure({
      page,
      data,
      window,
      event,
      message: detail.length > 200 ? `${detail.slice(0, 200)}…` : detail,
    });
    console.error("❌ 快手图文发布失败", e);
  }
}
