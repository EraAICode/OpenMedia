/**
 * 通用「合集」选择器（抖音 / 快手 / 头条）：按可见文字定位，不依赖易变的类名。
 *
 * 流程：表单里找到合集入口（文字含「选择合集」，或标签为「合集」那一行里的可点元素）→ 点开 →
 * 在新出现的弹层（下拉 / popover / modal）里找文字等于合集名的最小可见元素 → 点击 →
 * 弹层里若有「确定/确认/完成」按钮再点 → 校验合集那一行显示了合集名。
 * 选不上抛错（调用方按失败处理），不让作品静默落到合集外。
 */

const NORM = (t) => String(t || "").replace(/\s+/g, "");

async function evalStep(page, action, name, opts) {
  return page.evaluate(
    (act, want, o) => {
      const norm = (t) => String(t || "").replace(/\s+/g, "");
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!(r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none")) return false;
        for (let cur = el; cur; cur = cur.parentElement) {
          if (String(cur.className || "").includes("animate-hide")) return false;
        }
        return true;
      };
      // 合集那一行：label 文本恰为「合集」或「添加合集」等的元素向上找含可点控件的祖先
      const findRow = () => {
        const labels = [...document.querySelectorAll("span,div,label,p")].filter(
          (el) => visible(el) && el.children.length <= 1 && /^(加入|添加到|添加|选择)?合集$/.test(norm(el.textContent))
        );
        for (const lb of labels) {
          let p = lb.parentElement;
          for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
            if (p.querySelector("button,input,[role='button'],[class*=select],[class*=btn]")) return p;
          }
        }
        return null;
      };
      if (act === "read") {
        const row = findRow();
        const txt = norm(row ? row.textContent : "");
        return { ok: !!row && txt.includes(want), text: txt.slice(0, 80) };
      }
      if (act === "open") {
        // 先关掉遮挡表单的新手引导（头条「我知道了」）
        for (const b of document.querySelectorAll("button,span,div,a")) {
          if (visible(b) && b.children.length === 0 && /^(我知道了|知道了)$/.test(norm(b.textContent))) b.click();
        }
        const entry =
          [...document.querySelectorAll("button,span,div,a,input")].find(
            (el) =>
              visible(el) &&
              el.children.length <= 2 &&
              (/^选择合集$|^请选择合集$|^选择要加入到的合集$/.test(norm(el.textContent)) ||
                /选择合集|请选择合集|选择要加入到的合集/.test(el.getAttribute && (el.getAttribute("placeholder") || "")))
          ) || null;
        const row = findRow();
        const target =
          entry ||
          (row && row.querySelector("button,input,[role='button'],[class*=select],[class*=btn]"));
        if (!target) {
          const hits = [...document.querySelectorAll("*")].filter((e) => e.children.length <= 2 && /合集/.test(e.textContent || "") && (e.textContent || "").length < 40)
            .map((e) => `${e.tagName}.${String(e.className).slice(0, 30)}:${norm(e.textContent)}:${visible(e) ? "v" : "h"}`);
          return { ok: false, reason: "no-entry " + hits.slice(0, 8).join(" | ") };
        }
        const el = target.closest("button,[role='button'],[class*=select-selector],[class*=select]") || target;
        // 滚到视口中间，返回坐标交给真实鼠标点击（视口外的下拉不会展开）
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect();
        return { ok: true, how: entry ? "entry-text" : "row-control", x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      if (act === "pick") {
        // 文字恰为合集名的最小可见元素（排除表单行本身，避免点到已回填的显示文字）
        const row = findRow();
        let cands = [...document.querySelectorAll("li,div,span,p,label")].filter(
          (el) => visible(el) && norm(el.textContent) === want && !(row && row.contains(el) && !el.closest("[class*=option],[class*=dropdown],[class*=popover],[class*=popper],[class*=item],li,[role=option]"))
        );
        if (!cands.length) {
          // 选项可能带数量/前缀（如「落地怎么做 3个作品」「AI工具实操 共14个作品」）：退而取包含合集名的短文本
          cands = [...document.querySelectorAll("li,div,span,p,label")].filter((el) => {
            const t = norm(el.textContent);
            return visible(el) && t.includes(want) && t.length <= want.length + 16 && !(row && row.contains(el) && !el.closest("[class*=option],[class*=dropdown],[class*=popover],[class*=popper],[class*=item],li,[role=option]"));
          });
        }
        if (!cands.length) {
          // 列出弹层里可见的候选，方便排查
          const pops = [...document.querySelectorAll("[class*=popover],[class*=dropdown],[class*=modal],[class*=select-list],[class*=option],[role=listbox],[role=dialog]")]
            .filter(visible)
            .map((e) => norm(e.textContent).slice(0, 200));
          return { ok: false, reason: "not-found", pops: pops.slice(0, 5) };
        }
        cands.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length);
        const el = cands[0];
        const tgt = el.closest("li,[role=option],label,[class*=item],[class*=option]") || el;
        tgt.scrollIntoView({ block: "center" });
        // 有单选框就点单选框，否则点文字；交给真实鼠标点击（JS click 头条单选不生效）
        const radio = tgt.querySelector("input[type=radio],[class*=radio]");
        const r = (radio && radio.getBoundingClientRect().width > 0 ? radio : el).getBoundingClientRect();
        return { ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      if (act === "confirm") {
        const dlg = [...document.querySelectorAll("[class*=modal],[class*=dialog],[class*=popover],[role=dialog]")].filter(visible);
        for (const d of dlg) {
          for (const b of d.querySelectorAll("button,[role='button']")) {
            const t = norm(b.textContent);
            if (visible(b) && !b.disabled && /^(确定|确认|完成|保存)$/.test(t)) {
              b.click();
              return { ok: true, label: t };
            }
          }
        }
        return { ok: false };
      }
      return { ok: false, reason: "bad-action" };
    },
    action,
    NORM(name),
    opts || {}
  );
}

export async function selectCollectionByText(page, name, tag, opts = {}) {
  if (!name) return;
  if ((await evalStep(page, "read", name, opts)).ok) {
    console.log(`[${tag}] 合集已是「${name}」`);
    return;
  }
  // 合集行可能在视频处理完后才渲染：最多等 40 秒
  let opened = await evalStep(page, "open", name, opts);
  for (let i = 0; i < 40 && !opened.ok; i++) {
    await page.waitForTimeout(1000);
    opened = await evalStep(page, "open", name, opts);
  }
  if (!opened.ok) throw new Error(`[${tag}] 未找到合集入口（${opened.reason}）`);
  await page.waitForTimeout(600);
  await page.mouse.click(opened.x, opened.y);
  console.log(`[${tag}] 已打开合集选择（${opened.how}）`);

  let res = { ok: false, reason: "not-loaded" };
  for (let i = 0; i < 24 && !res.ok; i++) {
    await page.waitForTimeout(500);
    res = await evalStep(page, "pick", name, opts);
  }
  if (!res.ok) {
    throw new Error(
      `[${tag}] 合集「${name}」未找到（${res.reason}${res.pops && res.pops.length ? "；弹层内容: " + res.pops.join(" | ") : ""}）`
    );
  }
  await page.mouse.click(res.x, res.y);
  await page.waitForTimeout(800);
  const conf = await evalStep(page, "confirm", name, opts);
  if (conf.ok) {
    console.log(`[${tag}] 合集弹层已点「${conf.label}」`);
    await page.waitForTimeout(800);
  }
  let chk = { ok: false };
  for (let i = 0; i < 10 && !chk.ok; i++) {
    chk = await evalStep(page, "read", name, opts);
    if (!chk.ok) await page.waitForTimeout(500);
  }
  if (!chk.ok) {
    throw new Error(`[${tag}] 合集选择后表单未显示「${name}」（当前: ${chk.text || "空"}）`);
  }
  console.log(`[${tag}] 已选择合集: ${name}`);
}
