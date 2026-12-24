/**
 * 哔哩哔哩投稿扩展能力：
 * 1. parseBlblTopicCandidates — 解析参与话题候选词（字符串或数组）
 * 2. selectBlblTopic — 参与话题选择（页内推荐快选 + 「搜索更多话题」弹窗精准检索）
 *    注：严格按 exact > startsWith > includes 过滤模糊垃圾结果，绝不盲选不相关首条。
 * 3. trySelectBlblCollection — 加入合集兼容（账号未达 Lv2 未开通时识别提示并优雅跳过）
 */

export function parseBlblTopicCandidates(raw) {
  const list = Array.isArray(raw)
    ? raw
    : String(raw || "").split(/[,，|]+/);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const val = String(item || "").trim();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

const delay = (page, ms) =>
  typeof page.waitForTimeout === "function"
    ? page.waitForTimeout(ms)
    : new Promise((r) => setTimeout(r, ms));

async function closeTopicModalSafely(page) {
  return page
    .evaluate(() => {
      const dlg = document.querySelector(".bcc-dialog__wrap");
      if (!dlg) return false;
      const cancel = dlg.querySelector(
        ".bcc-button.submit-cancel, .bcc-dialog__close, [class*='close']"
      );
      if (cancel) {
        cancel.click();
        return true;
      }
      return false;
    })
    .catch(() => false);
}

/**
 * 选择 B 站「参与话题」（支持逗号/竖线分隔多候选词按顺序尝试）。
 * 1. 优先在页内推荐 `.tag-topic-list .hot-tag-item` 中做精确匹配快选；
 * 2. 页内未命中再点 `.tag-more` 打开「搜索更多话题」弹窗检索，严格过滤模糊无关词；
 * 3. 全部未命中时安全关闭弹窗并返回 `{ status: "not_found" }`，不阻断发布。
 */
export async function selectBlblTopic(page, topicSpec, opts = {}) {
  const candidates = parseBlblTopicCandidates(topicSpec);
  if (!candidates.length) return { status: "skipped", reason: "empty" };

  const searchWaitMs = Number.isFinite(opts.searchWaitMs)
    ? opts.searchWaitMs
    : 2200;
  const searchPollMs = Number.isFinite(opts.searchPollMs)
    ? opts.searchPollMs
    : 400;

  try {
    // 路径 A：页内推荐话题快选
    const inlineHit = await page.evaluate((list) => {
      const norm = (t) => String(t || "").replace(/\s+/g, "").toLowerCase();
      const items = [
        ...document.querySelectorAll(".tag-topic-list .hot-tag-item"),
      ];
      if (!items.length) return null;
      for (const kw of list) {
        const kwNorm = norm(kw);
        const found = items.find((el) => {
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return false;
          const t = String(el.innerText || el.textContent || "").trim();
          return norm(t) === kwNorm;
        });
        if (found) {
          const chosen = String(
            found.innerText || found.textContent || ""
          ).trim();
          const container = found.closest(".hot-tag-container");
          const already =
            container &&
            String(container.className || "").includes(
              "hot-tag-container-selected"
            );
          if (!already) found.click();
          return { kw, chosen, already: Boolean(already) };
        }
      }
      return null;
    }, candidates);

    if (inlineHit) {
      await delay(page, 600);
      console.log(
        `[blbl] 已选择参与话题: ${inlineHit.chosen}（页内推荐，关键词: ${inlineHit.kw}）`
      );
      return {
        status: "selected",
        mode: "inline",
        keyword: inlineHit.kw,
        chosen: inlineHit.chosen,
      };
    }

    // 路径 B：打开「搜索更多话题」弹窗检索
    const opened = await page.evaluate(() => {
      const more = document.querySelector(".tag-more");
      if (!more) return false;
      if (typeof more.scrollIntoView === "function") {
        more.scrollIntoView({ block: "center" });
      }
      more.click();
      return true;
    });
    if (!opened) {
      console.log("[blbl] 未找到「搜索更多话题」入口，已跳过");
      return { status: "skipped", reason: "no_more_button" };
    }

    let modalReady = false;
    for (let i = 0; i < 12; i++) {
      await delay(page, 300);
      modalReady = await page.evaluate(() => {
        const inp = document.querySelector("input.bcc-search-input");
        return Boolean(inp && inp.getBoundingClientRect().width > 20);
      });
      if (modalReady) break;
    }
    if (!modalReady) {
      await closeTopicModalSafely(page);
      console.log("[blbl] 话题搜索弹窗未展开，已跳过");
      return { status: "skipped", reason: "modal_not_opened" };
    }

    for (const kw of candidates) {
      await page.evaluate((keyword) => {
        const inp = document.querySelector("input.bcc-search-input");
        if (!inp) return;
        inp.focus();
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        ).set;
        setter.call(inp, keyword);
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      }, kw);

      const pollRounds = Math.max(1, Math.ceil(searchWaitMs / searchPollMs));
      let match = { state: "waiting" };
      for (let i = 0; i < pollRounds; i++) {
        await delay(page, searchPollMs);
        const elapsedMs = (i + 1) * searchPollMs;
        match = await page.evaluate(
          (keyword, allowNotFound) => {
            const norm = (t) =>
              String(t || "").replace(/\s+/g, "").toLowerCase();
            const dlg =
              document.querySelector(".bcc-dialog__wrap") ||
              (document.querySelector(".bcc-dialog__body") &&
                document.querySelector(".bcc-dialog__body").parentElement);
            if (!dlg) return { state: "no_dialog" };
            const items = [...dlg.querySelectorAll(".dialog-item")];
            if (!items.length) {
              return allowNotFound
                ? { state: "not_found" }
                : { state: "waiting" };
            }
            const kwNorm = norm(keyword);
            const scored = [];
            for (const item of items) {
              const nameEl = item.querySelector(".topic-tag-name");
              const rawName = nameEl
                ? String(nameEl.innerText || nameEl.textContent || "").trim()
                : String(item.innerText || item.textContent || "")
                    .trim()
                    .split("\n")[0]
                    .trim();
              if (!rawName) continue;
              const nameNorm = norm(rawName);
              let score = 0;
              if (nameNorm === kwNorm) score = 3;
              else if (nameNorm.startsWith(kwNorm)) score = 2;
              else if (nameNorm.includes(kwNorm)) score = 1;
              if (score > 0) {
                scored.push({ item, rawName, score });
              }
            }
            if (!scored.length) {
              return allowNotFound
                ? { state: "not_found" }
                : { state: "waiting" };
            }
            scored.sort((a, b) => b.score - a.score);
            const best = scored[0];
            const card =
              best.item.querySelector(".topic-card") ||
              best.item.querySelector(".check-radio-v2-box") ||
              best.item;
            card.click();
            return { state: "picked", chosen: best.rawName };
          },
          kw,
          elapsedMs >= 1000 || i === pollRounds - 1
        );
        if (match.state !== "waiting") break;
      }

      if (match.state === "picked") {
        await delay(page, 400);
        await page.evaluate(() => {
          const dlg = document.querySelector(".bcc-dialog__wrap") || document;
          const okBtn = dlg.querySelector(".bcc-button.submit-add");
          if (okBtn && !okBtn.disabled) okBtn.click();
        });
        await delay(page, 700);
        console.log(
          `[blbl] 已选择参与话题: ${match.chosen}（搜索关键词: ${kw}）`
        );
        return {
          status: "selected",
          mode: "search",
          keyword: kw,
          chosen: match.chosen,
        };
      }
      console.log(`[blbl] 参与话题关键词「${kw}」无精准匹配，继续尝试下一个`);
    }

    await closeTopicModalSafely(page);
    console.log(
      `[blbl] 未搜到匹配的参与话题（已尝试: ${candidates.join(" / ")}），已跳过`
    );
    return { status: "not_found", tried: candidates };
  } catch (e) {
    await closeTopicModalSafely(page);
    console.warn(
      `[blbl] 参与话题处理异常，已跳过: ${(e && e.message) || String(e)}`
    );
    return { status: "skipped", reason: (e && e.message) || String(e) };
  }
}

/**
 * 尝试选择 B 站「加入合集」（账号未达 Lv2 未开通时优雅跳过，不阻断发布）。
 */
export async function trySelectBlblCollection(page, collectionName) {
  const want = String(collectionName || "").trim();
  if (!want) return { status: "skipped", reason: "empty" };
  try {
    const check = await page.evaluate((name) => {
      const norm = (t) => String(t || "").replace(/\s+/g, "").trim();
      const titleEl = [...document.querySelectorAll(".video-season-title, div, span")].find(
        (el) => norm(el.innerText || el.textContent) === "加入合集"
      );
      if (!titleEl) return { status: "no_entry" };
      let row = titleEl.parentElement;
      for (let i = 0; i < 4 && row; i++, row = row.parentElement) {
        const txt = String(row.innerText || row.textContent || "");
        if (/需满足权益中心等级|开通合集功能|暂未开通/.test(txt)) {
          return { status: "unsupported", reason: "account_level" };
        }
        if (row.querySelector(".season-select, .bcc-select, [class*='select']")) {
          break;
        }
      }
      if (!row) return { status: "no_control" };
      const trigger = row.querySelector(
        ".season-select, .bcc-select-input-wrap, .bcc-select, [class*='select']"
      );
      if (!trigger) return { status: "no_control" };
      trigger.click();
      return { status: "opened", target: norm(name) };
    }, want);

    if (check.status === "unsupported") {
      console.log("[blbl] 当前账号未开通合集功能（需权益中心Lv2），已跳过");
      return { status: "unsupported", reason: "account_level" };
    }
    if (check.status !== "opened") {
      console.log(`[blbl] 合集入口不可用（${check.status}），已跳过`);
      return { status: "skipped", reason: check.status };
    }
    await delay(page, 800);
    const picked = await page.evaluate((name) => {
      const norm = (t) => String(t || "").replace(/\s+/g, "").trim();
      const wantNorm = norm(name);
      const opt = [
        ...document.querySelectorAll(
          ".bcc-option, li, .season-item, [class*='season'] div, [class*='option']"
        ),
      ].find((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const t = norm(el.innerText || el.textContent);
        return t === wantNorm || (t.includes(wantNorm) && t.length <= wantNorm.length + 12);
      });
      if (!opt) return false;
      opt.click();
      return true;
    }, want);
    if (!picked) {
      console.log(`[blbl] 合集列表中未找到「${want}」，已跳过`);
      return { status: "not_found", collection: want };
    }
    console.log(`[blbl] 已选择合集: ${want}`);
    return { status: "selected", collection: want };
  } catch (e) {
    console.warn(`[blbl] 合集处理异常，已跳过: ${(e && e.message) || String(e)}`);
    return { status: "skipped", reason: (e && e.message) || String(e) };
  }
}
