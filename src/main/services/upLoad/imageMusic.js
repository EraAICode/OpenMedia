/**
 * 图文背景音乐选择（快手等「搜索音乐 → 悬停行 → 点添加」类抽屉）。
 * music 规格：「歌名」或「歌名|歌手」。歌名去空格后需完全一致；给了歌手时歌手也需包含匹配，
 * 避免搜「简单的喜悦」选到同名的另一首歌。
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function parseMusicSpec(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  // 「歌名|歌手|搜索词」：搜索词可选（完整歌名搜不到原曲时用短词搜，再按歌名歌手核对）
  const [title, artist = "", query = ""] = s.split("|").map((x) => x.trim());
  if (!title) return null;
  return query ? { title, artist, query } : { title, artist };
}

export function normalizeMusicText(t) {
  return String(t || "")
    .replace(/[\s（）()【】\[\]·\-_—]+/g, "")
    .toLowerCase();
}

/**
 * @param {import('puppeteer-core').Page} page
 * @param {{ drawer: string, search: string, music: {title:string,artist:string}, addText?: string }} opt
 * @returns {Promise<{ok:true,title:string,artist:string}|{ok:false,reason:string}>}
 */
export async function pickMusicFromDrawer(page, { drawer, search, music, addText = "添加" }) {
  const input = await page.$(search);
  if (!input) return { ok: false, reason: "未找到音乐搜索框" };
  // 不用鼠标点击：抽屉动画/隐藏窗口下常报 Node is not clickable
  await input.evaluate((e) => {
    e.focus();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(e, "");
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.keyboard.type(music.query || music.title, { delay: 40 });
  await page.keyboard.press("Enter");
  await sleep(3000);

  // 找出抽屉里的歌曲行：含 mm:ss 时长的最小容器，取行内第一段文字为歌名、时长后的文字为歌手
  const rows = await page.evaluate((drawerSel) => {
    const root = document.querySelector(drawerSel);
    if (!root) return [];
    const out = [];
    const timeNodes = [...root.querySelectorAll("*")].filter(
      (e) => e.children.length === 0 && /^\d{1,2}:\d{2}$/.test((e.innerText || "").trim())
    );
    timeNodes.forEach((t, idx) => {
      let row = t;
      for (let i = 0; i < 6 && row; i++) {
        const parts = (row.innerText || "").split("\n").map((x) => x.trim()).filter(Boolean);
        if (parts.length >= 3) break;
        row = row.parentElement;
      }
      if (!row) return;
      // 「添加」按钮常在信息块外：优先用整条歌曲容器（类名含 item）
      const whole = row.closest("[class*='item'], [class*='Item'], li");
      if (whole && root.contains(whole) && whole !== root) row = whole;
      row.setAttribute("data-om-music-row", String(idx));
      const parts = (row.innerText || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const ti = parts.findIndex((x) => /^\d{1,2}:\d{2}$/.test(x));
      out.push({ idx, title: parts[0] || "", artist: parts.slice(ti + 1).filter((x) => x !== "|" && x !== "丨").join(" ") });
    });
    return out;
  }, drawer);
  if (!rows.length) return { ok: false, reason: `搜索「${music.title}」无结果` };

  const want = normalizeMusicText(music.title);
  const wantArtist = normalizeMusicText(music.artist);
  const hit = rows.find(
    (r) =>
      normalizeMusicText(r.title) === want &&
      (!wantArtist || normalizeMusicText(r.artist).includes(wantArtist))
  );
  if (!hit) {
    const cand = rows.slice(0, 5).map((r) => `${r.title}｜${r.artist}`).join("；");
    return { ok: false, reason: `没有歌名歌手都匹配「${music.title}${music.artist ? "｜" + music.artist : ""}」的曲目（前几条：${cand}）` };
  }
  const row = await page.$(`[data-om-music-row="${hit.idx}"]`);
  await row.evaluate((e) => {
    e.scrollIntoView({ block: "center" });
    for (const type of ["mouseover", "mouseenter", "mousemove"]) {
      e.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    }
  });
  await row.hover().catch(() => {});
  await sleep(800);
  const added = await row.evaluate((e, t) => {
    const btn =
      [...e.querySelectorAll("*")].find((x) => (x.innerText || "").trim() === t && x.offsetParent !== null) ||
      [...e.querySelectorAll("*")].find((x) => (x.textContent || "").trim() === t);
    if (!btn) return false;
    btn.click();
    return true;
  }, addText);
  if (!added) return { ok: false, reason: `悬停后未出现「${addText}」按钮` };
  await sleep(1500);
  return { ok: true, title: hit.title, artist: hit.artist };
}
