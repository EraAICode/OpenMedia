"use strict";

/**
 * sph 双槽位封面单测：
 * - 验证 SPH_COVER_SLOTS 选择器配置（vertical / horizon）
 * - 验证 resolveSphShareCoverPath（显式 > 同目录 4x3 兄弟图 > 回退主封面）
 * - 模拟横屏视频（有 .horizon-cover-wrap + 推荐气泡「直接编辑」）完整双槽位上传
 * - 模拟竖屏视频（无 .horizon-cover-wrap）只传 3:4 并安全跳过 4:3
 */

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { build } = require("esbuild");

function createFakeSphPage({ hasHorizon = true, showRecommendPopover = true }) {
  const uploadedFiles = [];
  const actions = [];
  const state = {
    verticalSrc: "https://cdn.example.com/default-vertical.jpg",
    horizonSrc: "https://cdn.example.com/default-horizon.jpg",
    recommendOpen: false,
    openDialog: null, // null | "vertical" | "horizon"
    toast: false,
  };

  const makeRect = (w = 120, h = 80) => ({ width: w, height: h, left: 0, top: 0, right: w, bottom: h });

  function buildRoot() {
    const makeImg = (src) => ({
      src,
      getBoundingClientRect: () => makeRect(100, 100),
    });

    const verticalSlot = {
      scrollIntoView() {},
      getBoundingClientRect: () => makeRect(120, 160),
      click() {
        actions.push("click-vertical-slot");
        if (showRecommendPopover) {
          state.recommendOpen = true;
        } else {
          state.openDialog = "vertical";
        }
      },
    };

    const horizonSlot = hasHorizon
      ? {
          scrollIntoView() {},
          getBoundingClientRect: () => makeRect(160, 120),
          click() {
            actions.push("click-horizon-slot");
            if (showRecommendPopover) {
              state.recommendOpen = true;
            } else {
              state.openDialog = "horizon";
            }
          },
        }
      : null;

    const makeRecommendWrap = () => ({
      getBoundingClientRect: () => makeRect(200, 140),
      querySelector(sel) {
        if (sel === ".btn-directly-edit") {
          // 模拟 Vue2 <mp-button> light DOM 结构：外层 wrapper 不响应点击，真正 handler 绑在内层 <button>
          const innerButton = {
            tagName: "BUTTON",
            getBoundingClientRect: () => makeRect(80, 28),
            click() {
              actions.push("click-directly-edit");
              state.recommendOpen = false;
              state.openDialog = actions.filter((a) => a === "click-horizon-slot").length > 0 ? "horizon" : "vertical";
            },
          };
          return {
            tagName: "DIV",
            outerHTML: '<div class="btn-directly-edit"><button>直接编辑</button></div>',
            scrollIntoView() {},
            getBoundingClientRect: () => makeRect(80, 28),
            querySelector(innerSel) {
              if (innerSel === "button, a") return innerButton;
              return null;
            },
            click() {
              actions.push("click-wrong-outer-wrapper");
            },
          };
        }
        return null;
      },
      querySelectorAll() {
        return [];
      },
    });

    const makeDialog = (kind) => {
      const title = kind === "horizon" ? "编辑分享卡片" : "编辑个人主页卡片";
      const fileInput = {
        accept: "image/jpeg,image/png",
        __slot: kind,
      };
      return {
        textContent: `${title} 上传封面 确定`,
        getBoundingClientRect: () => makeRect(720, 520),
        querySelector(sel) {
          if (sel === '.single-cover-uploader-wrap input[type="file"]') return fileInput;
          return null;
        },
        querySelectorAll(sel) {
          if (sel === "*") {
            return [
              {
                textContent: "上传封面",
                children: [],
                getBoundingClientRect: () => makeRect(80, 30),
                click() {
                  actions.push(`click-tab-upload-${kind}`);
                },
              },
            ];
          }
          if (sel === 'input[type="file"]') return [fileInput];
          if (sel === "button,.weui-desktop-btn,[role='button']") {
            return [
              {
                textContent: "确定",
                disabled: false,
                getBoundingClientRect: () => makeRect(96, 36),
                click() {
                  actions.push(`click-confirm-${kind}`);
                  if (kind === "vertical") {
                    state.verticalSrc = "https://qpic.cn/uploaded-vertical.jpg";
                  } else {
                    state.horizonSrc = "https://qpic.cn/uploaded-horizon.jpg";
                  }
                  state.openDialog = null;
                  state.toast = true;
                },
              },
            ];
          }
          return [];
        },
      };
    };

    const root = {
      get textContent() {
        return state.toast ? "封面已更新" : "";
      },
      querySelector(sel) {
        if (sel === ".vertical-cover-wrap .edit-btn" || sel === ".vertical-cover-wrap") {
          return verticalSlot;
        }
        if (sel === ".horizon-cover-wrap .edit-btn" || sel === ".horizon-cover-wrap") {
          return horizonSlot;
        }
        if (sel === ".vertical-cover-wrap .vertical-img-size" || sel === ".cover-img-vertical" || sel === ".vertical-cover-wrap img") {
          return makeImg(state.verticalSrc);
        }
        if (sel === ".horizon-cover-wrap .horizon-img-size" || sel === ".horizon-cover-wrap img") {
          return hasHorizon ? makeImg(state.horizonSrc) : null;
        }
        if (sel === '.single-cover-uploader-wrap input[type="file"]') {
          // 模拟页面上残留的错误 3:4 input，验证作用域必须优先命中当前 dialog
          return { accept: "image/jpeg,image/png", __slot: "root-stale-vertical" };
        }
        return null;
      },
      querySelectorAll(sel) {
        if (sel === ".img-recommend-wrap") {
          return state.recommendOpen ? [makeRecommendWrap()] : [];
        }
        if (sel === ".weui-desktop-dialog") {
          return state.openDialog ? [makeDialog(state.openDialog)] : [];
        }
        if (sel === 'input[type="file"]') {
          return [{ accept: "image/jpeg,image/png", __slot: "root-stale-vertical" }];
        }
        return [];
      },
    };
    return root;
  }

  const page = {
    uploadedFiles,
    actions,
    state,
    waitForTimeout: async () => {},
    keyboard: { press: async () => {} },
    async evaluate(fn, arg) {
      const prevDoc = global.document;
      global.document = {
        body: { innerText: "" },
        querySelector(sel) {
          if (sel === "wujie-app.wujie_iframe") return { shadowRoot: buildRoot() };
          return null;
        },
      };
      try {
        return await fn(arg);
      } finally {
        global.document = prevDoc;
      }
    },
    async evaluateHandle(fn, arg) {
      const el = await page.evaluate(fn, arg);
      return {
        asElement() {
          if (!el) return null;
          return {
            async uploadFile(filePath) {
              uploadedFiles.push({ slot: el.__slot, filePath });
            },
          };
        },
      };
    },
  };
  return page;
}

async function main() {
  const root = path.join(__dirname, "..");
  const outDir = path.join(root, "test/.cache");
  fs.mkdirSync(outDir, { recursive: true });
  const bundlePath = path.join(outDir, "sph-cover.cjs");

  await build({
    entryPoints: [path.join(root, "src/main/services/upLoad/sph.js")],
    bundle: true,
    platform: "node",
    format: "cjs",
    external: ["electron"],
    outfile: bundlePath,
  });

  const {
    SPH_COVER_SLOTS,
    resolveSphShareCoverPath,
    uploadSphCustomCover,
  } = require(bundlePath);

  assert.ok(SPH_COVER_SLOTS.vertical.slotSelectors.includes(".vertical-cover-wrap .edit-btn"));
  assert.ok(SPH_COVER_SLOTS.horizon.slotSelectors.includes(".horizon-cover-wrap .edit-btn"));

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "om-sph-cover-test-"));
  try {
    const vCover = path.join(workDir, "封面_3x4_1086x1448.png");
    const hCover = path.join(workDir, "封面_4x3_1440x1080.png");
    const explicitCover = path.join(workDir, "custom_share.png");
    fs.writeFileSync(vCover, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    fs.writeFileSync(hCover, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    fs.writeFileSync(explicitCover, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    // 1) resolveSphShareCoverPath 优先级
    assert.strictEqual(resolveSphShareCoverPath(vCover, explicitCover), explicitCover);
    assert.strictEqual(resolveSphShareCoverPath(vCover, ""), hCover);
    assert.strictEqual(resolveSphShareCoverPath(vCover, "/no/such/file.png"), hCover);

    // 2) 横屏视频：同时上传 3:4 和 4:3，命中推荐框「直接编辑」，且 file input 作用域隔离到各自 dialog
    const landPage = createFakeSphPage({ hasHorizon: true, showRecommendPopover: true });
    await uploadSphCustomCover(landPage, vCover);
    assert.deepStrictEqual(landPage.uploadedFiles, [
      { slot: "vertical", filePath: vCover },
      { slot: "horizon", filePath: hCover },
    ]);
    assert.strictEqual(
      landPage.actions.filter((a) => a === "click-directly-edit").length,
      2,
      "应自动点击两次推荐气泡中的「直接编辑」"
    );
    assert.strictEqual(landPage.state.verticalSrc, "https://qpic.cn/uploaded-vertical.jpg");
    assert.strictEqual(landPage.state.horizonSrc, "https://qpic.cn/uploaded-horizon.jpg");
    console.log("landscape dual-slot + recommend popover passed");

    // 3) 竖屏视频：无 .horizon-cover-wrap 时只传 3:4 并安全跳过 4:3
    const portPage = createFakeSphPage({ hasHorizon: false, showRecommendPopover: false });
    await uploadSphCustomCover(portPage, vCover);
    assert.deepStrictEqual(portPage.uploadedFiles, [
      { slot: "vertical", filePath: vCover },
    ]);
    console.log("portrait single-slot skip passed");
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  console.log("test-sph-cover passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
