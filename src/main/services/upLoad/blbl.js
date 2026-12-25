import path from "path";
import {
  capturePublishBaseline,
  readPageUrl,
  replyPublishFailure,
  replyPublishOutcome,
} from "./publishOutcome.js";
import {
  getCreativeStatementOption,
  resolveBlblCreativeStatementLabel,
} from "../../../shared/creativeStatement.js";
import {
  pollPageUntil,
  WAIT_SELECTOR_APPEAR_MS,
  WAIT_UPLOAD_PROCESSING_MS,
} from "./uploadTimeouts.js";
import {
  buildPlatformVideoText,
  normalizeVideoTags,
} from "../../../shared/videoMetadata.js";
import { selectBlblTopic, trySelectBlblCollection } from "./blblExtras.js";

async function waitForBlblAutoCover(page) {
  await pollPageUntil(
    page,
    () => {
      const main = document.querySelector(".cover-main");
      if (!main) return false;
      const empty = main.querySelector(".cover-empty");
      const img = main.querySelector(".cover-img");
      return !empty && !!img;
    },
    WAIT_UPLOAD_PROCESSING_MS,
    2000,
    "哔哩哔哩封面自动生成超时"
  );
}

export function findBlblCoverEntry(root = document) {
  // 2026-11-26 实测：点外层 .cover-empty 不弹窗，必须点里面的「添加封面」按钮 .cover-empty-pill
  return root.querySelector(".cover-empty .cover-empty-pill") || root.querySelector(".cover-empty");
}

/**
 * 视频上传成功后默认设置封面：
 * 点击「封面设置」→ 弹窗中滑块往左滑 10px → 点击「完成」。
 * 任何步骤失败均跳过，不阻断发布。
 */
async function handleBlblCover(page, coverPath) {
  try {
    // 1. 等待并点击新版封面设置入口
    const deadline = Date.now() + WAIT_SELECTOR_APPEAR_MS;
    let coverEntry = null;
    while (!coverEntry && Date.now() < deadline) {
      const handle = await page
        .evaluateHandle(findBlblCoverEntry)
        .catch(() => null);
      coverEntry = handle?.asElement() || null;
      if (!coverEntry) {
        await handle?.dispose();
        await page.waitForTimeout(2000);
      }
    }
    if (!coverEntry) throw new Error("未找到哔哩哔哩封面设置入口");
    await coverEntry.click({ delay: 200 });
    await coverEntry.dispose();
    console.log("[blbl] 已点击封面设置入口");

    // 2. 等待封面编辑弹窗。视频刚传完 B 站还在处理时，点入口不会弹窗（2026-11-26 第18、19集首发都卡在这里），
    //    所以每 20 秒没弹出就重新点一次入口，总时长仍以 WAIT_SELECTOR_APPEAR_MS 为上限
    const dialogDeadline = Date.now() + WAIT_SELECTOR_APPEAR_MS;
    let dialogOpen = false;
    for (let attempt = 1; !dialogOpen && Date.now() < dialogDeadline; attempt++) {
      dialogOpen = await page
        .waitForSelector(".cover-editor.bcc-dialog__wrap", { visible: true, timeout: 20000 })
        .then(() => true)
        .catch(() => false);
      if (dialogOpen) break;
      // 重试改用元素自身的 click()：鼠标点击可能落在遮罩/引导浮层上（坐标点到的不是入口）
      const info = await page
        .evaluate((find) => {
          const el = new Function(`return (${find})`)()(document);
          if (!el) return { found: false };
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          el.scrollIntoView({ block: "center" });
          el.click();
          return {
            found: true,
            covered: !!top && top !== el && !el.contains(top),
            topCls: top ? String(top.className).slice(0, 60) : "",
          };
        }, findBlblCoverEntry.toString())
        .catch((e) => ({ found: false, err: String(e).slice(0, 80) }));
      console.log(`[blbl] 封面弹窗未出现，重新点击入口（第 ${attempt} 次）`, JSON.stringify(info));
    }
    if (!dialogOpen) throw new Error("哔哩哔哩封面编辑弹窗一直未出现");
    await page.waitForTimeout(1000); // 等待弹窗内组件渲染

    if (coverPath) {
      // 自定义封面：切到「上传封面」tab → 往弹窗里的 file input 送图
      const dlgText = await page.evaluate(() => (document.querySelector(".cover-editor")?.innerText || "").replace(/\s+/g, " ").slice(0, 200));
      console.log("[blbl] 封面弹窗:", dlgText);
      await page.evaluate(() => {
        const c = document.querySelector(".cover-editor") || document;
        const t = [...c.querySelectorAll("*")].find((e) => e.children.length === 0 && /^(上传封面|本地上传|上传图片)$/.test((e.textContent || "").trim()));
        if (t) t.click();
      });
      await page.waitForTimeout(1000);
      let input = null;
      for (let i = 0; i < 20 && !input; i++) {
        input = await page.$('.cover-editor input[type="file"]');
        if (!input) await page.waitForTimeout(500);
      }
      if (!input) throw new Error("哔哩哔哩封面弹窗里没找到上传 input");
      await input.uploadFile(path.resolve(coverPath));
      console.log("[blbl] 已上传自定义封面:", coverPath);
      await page.waitForTimeout(4000);
      const prev = await page.evaluate(() => [...document.querySelectorAll(".cover-editor img")].map((i) => (i.src || "").slice(0, 60)).join(" | "));
      console.log("[blbl] 封面弹窗内图片:", prev);
    } else {
    // 3. 滑块往左滑 10px
    const handle = await page.waitForSelector(".vue-slider-dot-handle", {
      visible: true,
      timeout: WAIT_SELECTOR_APPEAR_MS,
    });
    const box = await handle.boundingBox();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx - 10, cy, { steps: 5 });
      await page.mouse.up();
      console.log("[blbl] 滑块已往左滑 10px");
    }

    }
    await page.waitForTimeout(500);

    // 4. 点击「完成」按钮
    const submitClicked = await page.evaluate(() => {
      const container = document.querySelector(".cover-editor") || document;
      const btns = container.querySelectorAll(".button.submit");
      for (const btn of btns) {
        if ((btn.textContent || "").trim().includes("完成")) {
          btn.click();
          return true;
        }
      }
      return false;
    });
    if (submitClicked) {
      // 改了 4:3 后会弹「个人空间封面未修改」→ 确认同步 → 再点完成
      await page.waitForTimeout(2000);
      const synced = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button,.button,span,div")].find((x) => x.children.length === 0 && (x.textContent || "").trim() === "确认同步" && x.getBoundingClientRect().width > 0);
        if (b) { b.click(); return true; }
        return false;
      });
      if (synced) {
        await page.waitForTimeout(2000);
        await page.evaluate(() => {
          const c = document.querySelector(".cover-editor");
          if (!c || c.getBoundingClientRect().width === 0) return;
          for (const btn of c.querySelectorAll(".button.submit")) if ((btn.textContent || "").includes("完成")) { btn.click(); break; }
        });
      }
      console.log("[blbl] 封面设置完成", synced ? "（已确认同步16:9）" : "");
    } else {
      console.warn("[blbl] 未找到封面完成按钮，跳过");
    }

    await page.waitForTimeout(1000); // 等待弹窗关闭
  } catch (e) {
    console.warn("[blbl] 封面设置失败，跳过:", e?.message || e);
  }
}

async function selectBlblCreativeStatement(page, data) {
  const value = data.data && data.data.creativeStatement;
  console.log("[blbl] creativeStatement 值 =", value);
  // 注意：「无标注」对应 B 站「内容无需标注」，也必须主动点选，不能跳过
  const opt = getCreativeStatementOption(value);
  const label = resolveBlblCreativeStatementLabel(value);
  console.log(
    "[blbl] 准备选择创作声明:",
    label,
    "optionalAuth=",
    !!opt.optionalAuth
  );

  const trigger = await page.$(
    ".statement-content .bcc-select-input-wrap input"
  );
  if (!trigger) {
    console.warn("未找到哔哩哔哩创作声明选择器，跳过");
    return;
  }
  await trigger.click({ delay: 200 });
  // 隐藏窗口（CLI）里下拉列表常常不展开（display:none 不变），原先在这里死等 5 分钟。
  // 现在只短等；没展开也继续——选项一直在 DOM 里，下面直接 click() 照样能触发 Vue 的选择。
  await page
    .waitForSelector(".statement-content .bcc-select-list-wrap", {
      visible: true,
      timeout: 5000,
    })
    .catch(() =>
      console.warn("[blbl] 创作声明下拉未展开（隐藏窗口常见），直接点选项")
    );

  const picked = await page.evaluate(
    (text, isAuthOption) => {
      if (isAuthOption) {
        const auth = document.querySelector(
          ".statement-content .auth-content .option-text"
        );
        if (auth && auth.textContent.trim() === text) {
          auth.closest(".auth-content")?.click();
          return true;
        }
        return false;
      }
      const spans = document.querySelectorAll(
        ".statement-content li.bcc-option span"
      );
      for (const span of spans) {
        if (span.textContent.trim() === text) {
          span.closest("li.bcc-option")?.click();
          return true;
        }
      }
      return false;
    },
    label,
    !!opt.optionalAuth
  );

  if (!picked) {
    console.warn(`未找到哔哩哔哩创作声明选项: ${label}`);
  }
  await page.waitForTimeout(300);
  const chosen = await page
    .$eval(".statement-content .bcc-select-input-wrap input", (el) => el.value)
    .catch(() => "");
  console.log(`[blbl] 创作声明当前值: ${chosen || "(空)"}`);
}

export default async function (page, data, window, event) {
  const isDraftMode =
    data.publishMode === "draft" || data.publishToDraft === true;
  const text = buildPlatformVideoText("哔哩哔哩", data.data);

  console.log(data);
  try {
    let sel = '.bcc-upload input[type="file"]';
    await page.waitForSelector(sel, { timeout: WAIT_SELECTOR_APPEAR_MS });
    const uploadInputs = await page.$(sel);
    await uploadInputs.uploadFile(path.resolve(data.filePath));
  } catch (err) {
    console.error("文件上传失败:", err);
  }

  try {
    const selector = '.input-instance input[placeholder="请输入稿件标题"]';
    await page.waitForSelector(selector, { timeout: WAIT_SELECTOR_APPEAR_MS });
    const input = await page.$(selector);
    await input.click({ clickCount: 3 }); // 三击全选
    await page.keyboard.press("Backspace"); // 删除内容
    await page.keyboard.type(text.title, { delay: 50 });
  } catch (e) {
    console.error("❌ 输入标题失败", e);
  }

  // 标题输入完后立即选择创作声明（必须声明）
  try {
    await selectBlblCreativeStatement(page, data);
  } catch (e) {
    console.warn("哔哩哔哩创作声明选择未完成:", e?.message || e);
  }

  try {
    const selector = ".video-human-type .select-container";
    await page.waitForSelector(selector, { timeout: WAIT_SELECTOR_APPEAR_MS });
    const input = await page.$(selector);
    await input.click();
    await page.waitForSelector(".human-type-list", {
      timeout: WAIT_SELECTOR_APPEAR_MS,
    });
    // 分区：优先 data.data.blblZone / publishOptions.blbl.zone，默认「人工智能」，依次退到科技数码、知识
    const opts = (data.publishOptions && data.publishOptions.blbl) || {};
    const customZone =
      (data.data && data.data.blblZone) || opts.zone || "";
    const zones = [customZone, ...BLBL_DEFAULT_ZONES].filter(Boolean);
    let picked = "";
    for (const z of zones) {
      const el = await page.$(`.human-type-list div[title="${z}"]`);
      if (el) {
        await el.click();
        picked = z;
        break;
      }
    }
    if (!picked) throw new Error(`找不到分区：${zones.join("/")}`);
    console.log(`[blbl] 分区：${picked}`);
  } catch (e) {
    console.error("❌ 输入类型失败", e);
  }
  try {
    const selector = ".desc-container .ql-editor";
    await page.waitForSelector(selector, { timeout: WAIT_SELECTOR_APPEAR_MS });
    const input = await page.$(selector);
    await input.click();
    // 清掉旧内容再输入：B 站投稿页同分区可能恢复上次简介，不清空会追加成双份
    await input
      .evaluate((el) => {
        el.focus();
        const sel = window.getSelection();
        if (sel && sel.selectAllChildren) {
          sel.selectAllChildren(el);
          if (document.execCommand) document.execCommand("delete");
        }
      })
      .catch(() => {});
    if (text.description) {
      await page.keyboard.type(text.description);
    }
  } catch (e) {
    console.error("❌ 输入简介失败", e);
  }
  try {
    const tag = normalizeVideoTags(data.data.tags);
    const selector = ".tag-container .input-instance input";
    await page.waitForSelector(selector, { timeout: WAIT_SELECTOR_APPEAR_MS });
    // 选分区后 B 站会自动带出推荐标签（如「游戏杂谈、守望先锋、吃鸡」），先清掉再填自己的
    await page.waitForTimeout(1000);
    await clearBlblTagsExcept(page, []);
    const input = await page.$(selector);
    await input.focus();
    console.log(tag);
    for (let i = 0; i < tag.length; i++) {
      // 优先调用页面标签组件自带的 setCustomTag：键盘模拟输入中文时 B 站只认到最后一个字（会生成「型」这类残字），
      // 且话题专用词（如「AI大模型」「vibe知识大赏」）会被平台拒收，组件方法能拿到拒收原因
      const res = await page
        .evaluate(async (t) => {
          const el = document.querySelector(".tag-container");
          const vm = el && el.__vue__;
          if (!vm || typeof vm.setCustomTag !== "function") return null;
          return await vm.setCustomTag(t, { silent: true });
        }, tag[i])
        .catch(() => null);
      if (res && res.ok === false) {
        console.warn(`[blbl] 标签「${tag[i]}」未添加：${res.reason || "平台拒绝"}`);
      } else if (!res) {
        // 组件不可用时退回键盘输入：输入一个词后按回车
        await page.keyboard.type(tag[i], { delay: 100 });
        await page.keyboard.press("Enter");
        await input.focus();
      }
      await page.waitForTimeout(500);
    }
  } catch (e) {
    console.error("❌ 输入标签失败", e);
  }

  try {
    // 用 pollPageUntil 替代 waitForSelector，避免 puppeteer 默认 protocolTimeout
    // (约 180s) 把单次 Runtime.callFunctionOn 砍掉，导致弱网/大文件场景下假性超时。
    await pollPageUntil(
      page,
      () => !!document.querySelector(".file-item-content-status .success"),
      WAIT_UPLOAD_PROCESSING_MS,
      2000,
      "等待哔哩哔哩视频上传完成超时"
    );
  } catch (e) {
    console.warn("哔哩哔哩视频上传未完成，跳过后续步骤:", e?.message || e);
  }

  await handleBlblCover(page, data.data && data.data.coverPath);

  // 参与话题（可选）：选中后 B 站会自动将其插入标签列表第一位，下文 clearBlblTagsExcept 须保留该词
  let blblTopicResult = null;
  if (data.data && data.data.blblTopic) {
    blblTopicResult = await selectBlblTopic(page, data.data.blblTopic);
  }

  // 加入合集（可选）：若账号未达 Lv2 未开通则自动识别提示并跳过，不阻断发布
  let blblCollectionResult = null;
  if (data.data && data.data.collection) {
    blblCollectionResult = await trySelectBlblCollection(
      page,
      data.data.collection
    );
  }

  try {
    await page.waitForTimeout(500);
    // 点击一下空白的区域
    await page.click("body", { delay: 200 });
    await page.waitForSelector(".submit-container .submit-add", {
      timeout: WAIT_SELECTOR_APPEAR_MS,
    });
    // 存到草稿
    await page.waitForSelector(".submit-draft", {
      timeout: WAIT_SELECTOR_APPEAR_MS,
    });
    // B 站在视频上传完成后会用文件名自动回填标题，可能覆盖前面输入的标题（如变成「最终版」）。
    // 提交前回读标题，不一致就重新输入，最多 3 次；仍不一致则不提交。
    await ensureBlblTitle(page, text.title);
    // 提交前再清一次：保留本次标签 + 已选中的参与话题（防止误删话题关联标签）
    const keepTags = [
      ...normalizeVideoTags(data.data.tags),
      ...(blblTopicResult && blblTopicResult.chosen
        ? [blblTopicResult.chosen]
        : []),
    ];
    await clearBlblTagsExcept(page, keepTags);
    // 「立即投稿」灰着（多半是封面没设上）时点了也没用，直接报明确原因，不再报「地址未变化」
    if (!isDraftMode) {
      const block = await page.evaluate(() => {
        const btn = document.querySelector(".submit-container .submit-add");
        const noCover = !!document.querySelector(".cover-main .cover-empty");
        const disabled = !!btn && (btn.classList.contains("disabled") || btn.hasAttribute("disabled") || getComputedStyle(btn).pointerEvents === "none" || parseFloat(getComputedStyle(btn).opacity) < 0.8);
        return noCover ? "封面未设置" : disabled ? "立即投稿按钮不可点" : "";
      });
      if (block) throw new Error(`哔哩哔哩${block}，未提交（不重试）`);
    }
    const urlBefore = readPageUrl(page);
    const baselineSignals = await capturePublishBaseline(page);
    if (isDraftMode) {
      await page.click(".submit-draft", { delay: 200 });
    } else {
      // 发布
      await page.click(".submit-add", { clickCount: 2, delay: 200 });
    }
    // 检测._phone-label_1eni7_34 消失
    console.log(
      isDraftMode ? "✅ 哔哩哔哩视频已保存草稿" : "✅ 哔哩哔哩视频上传成功"
    );
    await replyPublishOutcome({
      page,
      data,
      window,
      event,
      urlBefore,
      baselineSignals,
      isDraftMode,
      successMessage: isDraftMode ? "保存草稿成功" : "上传成功",
      extraPayload: {
        ...(blblTopicResult ? { blblTopicResult } : {}),
        ...(blblCollectionResult ? { blblCollectionResult } : {}),
      },
    });
  } catch (e) {
    // 失败瞬间截图留证（登录过期 / 风控弹窗 / 元素改版都能一眼看出）
    const detail = (e && e.message) || String(e);
    await replyPublishFailure({
      page,
      data,
      window,
      event,
      message: detail.length > 200 ? `${detail.slice(0, 200)}…` : detail,
      closeWindow: true,
    });
    console.error("❌ 发布失败", e);
  }
}

const BLBL_DEFAULT_ZONES = ["人工智能", "科技数码", "知识"];

async function clearBlblTagsExcept(page, keep) {
  const keepSet = new Set((keep || []).map((t) => String(t).replace(/^#/, "").trim()));
  for (let round = 0; round < 20; round++) {
    const tags = await page.$$(".label-item-v2-container");
    let cleared = false;
    for (const t of tags) {
      const name = await t
        .$eval(".label-item-v2-content", (e) => (e.innerText || "").trim())
        .catch(() => "");
      if (!name || keepSet.has(name)) continue;
      // 优先用标签组件的 deleteTag（点关闭图标在页面刚加载时常不生效），不行再点图标
      const viaVm = await page
        .evaluate((n) => {
          const el = document.querySelector(".tag-container");
          const vm = el && el.__vue__;
          if (!vm || typeof vm.deleteTag !== "function") return false;
          vm.deleteTag(n);
          return true;
        }, name)
        .catch(() => false);
      await page.waitForTimeout(300);
      const still = await page
        .$$eval(".label-item-v2-content", (els, n) => els.some((e) => (e.innerText || "").trim() === n), name)
        .catch(() => true);
      if (viaVm && !still) {
        console.log(`[blbl] 去掉标签：${name}`);
        cleared = true;
        break;
      }
      const x = await t.$('[class*="close"]');
      if (!x) continue;
      await x.click().catch(() => {});
      console.log(`[blbl] 去掉标签：${name}`);
      await page.waitForTimeout(400);
      cleared = true;
      break; // 列表会重排，重新取
    }
    if (!cleared) return;
  }
}

async function ensureBlblTitle(page, title) {
  const selector = '.input-instance input[placeholder="请输入稿件标题"]';
  const want = String(title || "").trim();
  if (!want) return;
  for (let i = 0; i < 3; i++) {
    const cur = await page
      .$eval(selector, (el) => String(el.value || "").trim())
      .catch(() => "");
    if (cur === want) return;
    console.log(`[blbl] 标题被改成「${cur}」，重新填写（第 ${i + 1} 次）`);
    const input = await page.$(selector);
    if (!input) break;
    await input.click({ clickCount: 3 });
    await page.keyboard.press("Backspace");
    await page.keyboard.type(want, { delay: 30 });
    await page.waitForTimeout(1500);
  }
  const final = await page
    .$eval(selector, (el) => String(el.value || "").trim())
    .catch(() => "");
  if (final !== want) {
    throw new Error(`哔哩哔哩标题回读不一致（当前「${final}」），已停止提交`);
  }
}
