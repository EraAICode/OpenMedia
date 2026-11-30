/**
 * 视频号图文（发表动态）：channels.weixin.qq.com/platform/post/finderNewLifeCreate
 * 页面在 wujie 影子树里（wujie-app.wujie_iframe 的 shadowRoot）。
 *
 * 流程：清残留缩略图 → 影子树 input[type=file] uploadFile → 等缩略图数 = N → 标题（≤22字）→ 描述（.input-editor，回读）
 *       → 背景音乐：上传后平台会自动配一首推荐曲，必须改掉——指定了就搜索后悬停行点「选择」并回读，
 *         没指定/找不到就点「不添加音乐」→ 保存草稿 / 发表（按钮自身 click）。
 * 音乐规格「歌名|歌手」，与视频号曲库条目首行「歌名 - 歌手」比对。
 */
import { readPageUrl, replyPublishFailure, replyPublishOutcome } from "./publishOutcome.js";
import { buildPlatformVideoText } from "../../../shared/videoMetadata.js";
import { parseMusicSpec, normalizeMusicText } from "./imageMusic.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = `document.querySelector("wujie-app.wujie_iframe") && document.querySelector("wujie-app.wujie_iframe").shadowRoot`;

async function inRoot(page, fnBody, ...args) {
  // fnBody: (root, ...args) => any，在影子树根上执行；不能写 async（打包后页面里没有辅助函数）
  return page.evaluate(
    (rootExpr, body, a) => {
      // eslint-disable-next-line no-eval
      const root = eval(rootExpr);
      if (!root) return { __noRoot: true };
      // eslint-disable-next-line no-new-func
      return new Function("root", "args", body)(root, a);
    },
    ROOT,
    fnBody,
    args
  );
}

async function waitRoot(page, timeoutMs = 60000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const ok = await inRoot(page, `return !!root.querySelector('input[type="file"][accept*="image"]');`).catch(() => false);
    if (ok === true) return;
    await sleep(1000);
  }
  throw new Error("视频号图文页未加载出图片上传框（可能未登录或页面改版）");
}

async function typeInto(page, selector, text) {
  await inRoot(page, `const e = root.querySelector(args[0]); if (!e) return false; e.scrollIntoView({block:"center"}); e.focus(); return true;`, selector);
  await page.keyboard.down("Meta");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Meta");
  await page.keyboard.press("Backspace");
  await page.keyboard.type(text, { delay: 20 });
}

async function readField(page, selector) {
  return inRoot(page, `const e = root.querySelector(args[0]); return e ? String(e.value !== undefined ? e.value : e.innerText || "") : "";`, selector);
}

const MUSIC_ITEM = `const lab = [...root.querySelectorAll(".label")].find((e) => (e.textContent || "").trim() === "音乐"); const item = lab && lab.closest(".form-item");`;

async function openMusicPanel(page) {
  return inRoot(page, `${MUSIC_ITEM} if (!item) return false; const o = item.querySelector(".link-list-options"); if (o && getComputedStyle(o).display !== "none") return true; item.scrollIntoView({block:"center"}); const d = item.querySelector(".link-display-wrap"); if (!d) return false; d.click(); return true;`);
}

async function currentMusic(page) {
  return inRoot(page, `${MUSIC_ITEM} if (!item) return ""; const t = item.querySelector(".bgm-form-content-wrap .text"); return t ? t.textContent.trim() : "";`);
}

async function chooseNoMusic(page) {
  await openMusicPanel(page);
  await sleep(800);
  return inRoot(page, `${MUSIC_ITEM} const w = item && [...item.querySelectorAll(".wordings")].find((e) => e.textContent.trim() === "不添加音乐"); if (!w) return false; w.click(); return true;`);
}

async function pickSphMusic(page, music) {
  if (!(await openMusicPanel(page))) return { ok: false, reason: "未找到音乐选择框" };
  await sleep(1000);
  await inRoot(page, `${MUSIC_ITEM} const i = item.querySelector('input[placeholder*="搜索歌名"]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ""); i.dispatchEvent(new Event("input", { bubbles: true })); return true;`);
  await page.keyboard.type(music.query || music.title, { delay: 30 });
  await page.keyboard.press("Enter");
  await sleep(3500);
  const want = normalizeMusicText(music.title);
  const wantArtist = normalizeMusicText(music.artist);
  const rows = await inRoot(page, `${MUSIC_ITEM} return [...item.querySelectorAll(".link-list-options .bgm-item-wrap")].map((e, i) => { e.setAttribute("data-om-bgm", String(i)); return (e.querySelector(".title") || e).textContent.trim(); });`);
  if (!Array.isArray(rows) || !rows.length) return { ok: false, reason: `搜索「${music.title}」无结果` };
  const idx = rows.findIndex((line) => {
    const [t, a = ""] = line.split(/\s+-\s+/);
    return normalizeMusicText(t) === want && (!wantArtist || normalizeMusicText(a).includes(wantArtist));
  });
  if (idx < 0) return { ok: false, reason: `没有歌名歌手都匹配「${music.title}${music.artist ? "｜" + music.artist : ""}」的曲目（前几条：${rows.slice(0, 5).join("；")}）` };
  // 「选择」按钮悬停才出现：真实鼠标移到行上
  const rect = await inRoot(page, `const r = root.querySelector('[data-om-bgm="${idx}"]'); r.scrollIntoView({block:"center"}); const b = r.getBoundingClientRect(); return {x: b.left + b.width/2, y: b.top + b.height/2};`);
  await page.mouse.move(rect.x, rect.y);
  await sleep(800);
  const clicked = await inRoot(page, `const b = root.querySelector('[data-om-bgm="${idx}"] .selected-icon button'); if (!b) return false; b.click(); return true;`);
  if (!clicked) return { ok: false, reason: "悬停后未出现「选择」按钮" };
  await sleep(1500);
  const shown = await currentMusic(page);
  if (normalizeMusicText(shown) !== normalizeMusicText(rows[idx])) return { ok: false, reason: `选择后显示为「${shown}」，与目标「${rows[idx]}」不一致` };
  return { ok: true, title: rows[idx] };
}

export default async function sphImagePost(page, data, window, event) {
  const isDraftMode = data.publishMode === "draft" || data.publishToDraft === true;
  const submitText = isDraftMode ? "保存草稿" : "发表";
  const images = (data.data && data.data.images) || [];
  const warnings = [];
  try {
    if (images.length > 18) throw new Error(`视频号图文最多 18 张，本次 ${images.length} 张`);
    await waitRoot(page);
    await sleep(1500);

    // 清掉残留缩略图（页面恢复的未发表内容）
    let removed = 0;
    for (let i = 0; i < 25; i++) {
      const r = await inRoot(page, `const d = root.querySelector(".thumb-item .delete-icon, .thumb-item .delete-mask"); if (!d) return false; d.click(); return true;`);
      if (r !== true) break;
      removed++;
      await sleep(300);
    }
    if (removed) console.log(`[sph-images] 已清掉残留 ${removed} 张`);

    const input = await page.evaluateHandle(() => document.querySelector("wujie-app.wujie_iframe").shadowRoot.querySelector('input[type="file"][accept*="image"]'));
    await input.asElement().uploadFile(...images);
    const end = Date.now() + 180000;
    let n = 0;
    while (Date.now() < end) {
      n = await inRoot(page, `return root.querySelectorAll(".thumb-list .thumb-item").length;`);
      if (n >= images.length) break;
      await sleep(1500);
    }
    if (n < images.length) throw new Error(`视频号图片上传未完成（${n}/${images.length}）`);
    console.log(`[sph-images] 已上传 ${n} 张图片`);
    await sleep(2000);

    const meta = buildPlatformVideoText("视频号", data.data);
    const title = String(data.data.title || meta.title || "").trim().slice(0, 22);
    const TITLE_SEL = 'input[placeholder*="填写标题"]';
    await typeInto(page, TITLE_SEL, title);
    const titleLanded = await readField(page, TITLE_SEL);
    if (normalizeMusicText(titleLanded) !== normalizeMusicText(title)) throw new Error(`视频号图文标题未写入（当前「${titleLanded}」）`);

    const DESC_SEL = ".input-editor";
    const desc = String(meta.description || data.data.description || "").trim();
    if (desc) {
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
        await typeInto(page, DESC_SEL, desc);
        await sleep(500);
        const landed = String(await readField(page, DESC_SEL)).replace(/\s+/g, "");
        ok = landed.includes(desc.replace(/\s+/g, "").slice(0, 12));
      }
      if (!ok) throw new Error("视频号图文描述未写入（回读校验失败）");
    }
    console.log(`[sph-images] 标题、描述已填写`);

    const auto = await currentMusic(page);
    const music = parseMusicSpec(data.data.music);
    console.log(`[sph-images] 平台自动配乐「${auto}」，目标：${music ? `${music.title}｜${music.artist}` : "不添加音乐"}`);
    if (music) {
      const picked = await pickSphMusic(page, music);
      if (picked.ok) {
        console.log(`[sph-images] 已选音乐：${picked.title}`);
      } else {
        warnings.push(`视频号背景音乐未添加：${picked.reason}`);
        console.warn("[sph-images]", warnings[warnings.length - 1]);
        await chooseNoMusic(page);
      }
    } else if (auto) {
      await chooseNoMusic(page);
    }
    await sleep(800);
    const finalMusic = await currentMusic(page);
    console.log(`[sph-images] 回读音乐：「${finalMusic || "不添加音乐"}」`);
    if (data.data && data.data.collection) warnings.push(`视频号图文暂未接入合集，未加入「${data.data.collection}」`);

    const urlBefore = readPageUrl(page);
    const clicked = await inRoot(page, `const b = [...root.querySelectorAll("button")].find((x) => (x.innerText || "").trim() === args[0] && x.offsetParent !== null && !x.disabled); if (!b) return false; b.scrollIntoView({block:"center"}); b.click(); return true;`, submitText);
    if (clicked !== true) throw new Error(`未找到可用的「${submitText}」按钮`);
    console.log(isDraftMode ? "✅ 视频号图文已点击保存草稿" : "✅ 视频号图文已触发发表");
    await replyPublishOutcome({
      page,
      data,
      window,
      event,
      urlBefore,
      isDraftMode,
      successMessage: isDraftMode ? "保存草稿成功" : "上传成功",
      extraPayload: { ...(warnings.length ? { warnings } : {}), music: finalMusic || "" },
    });
  } catch (e) {
    const detail = (e && e.message) || String(e);
    await replyPublishFailure({ page, data, window, event, message: detail.length > 200 ? `${detail.slice(0, 200)}…` : detail });
    console.error("❌ 视频号图文发布失败", e);
  }
}
