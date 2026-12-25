"use strict";

/**
 * dy 双槽位封面自适应单测：
 * - resolveDyCoverPaths（3:4+4:3 兄弟图、4:3+3:4 兄弟图、单图无兄弟）
 * - 横屏视频（slot[0]=160×120 横封面4:3, slot[1]=90×120 竖封面3:4）：先传 4:3 再传 3:4，杜绝双重裁切
 * - 竖屏视频（slot[0]=90×120 竖封面3:4, slot[1]=150×120 hcover）：有 4:3 兄弟图双槽全传，无则只传 3:4
 * - 兜底未知单槽位：保持兼容只传 3:4
 */

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { build } = require("esbuild");

function createFakeDyPage(mode) {
  const uploaded = [];
  const clicks = [];
  const modalState = { open: false, title: "", slotIdx: -1 };
  const slotSrcs =
    mode === "single"
      ? ["https://p0-creator-media-private.douyin.com/default-0.jpg"]
      : [
          "https://p0-creator-media-private.douyin.com/default-0.jpg",
          "https://p0-creator-media-private.douyin.com/default-1.jpg",
        ];

  let uploadSeq = 0;
  const makeRect = (w, h, x = 0, y = 0) => ({
    width: w,
    height: h,
    left: x,
    top: y,
    right: x + w,
    bottom: y + h,
  });

  const makeControls = () => {
    if (mode === "horizontal") {
      return [
        { w: 160, h: 120, tip: "横封面4:3", cls: "cover-ybR0xM", idx: 0 },
        { w: 90, h: 120, tip: "竖封面3:4", cls: "cover-ybR0xM", idx: 1 },
      ];
    }
    if (mode === "vertical") {
      return [
        { w: 90, h: 120, tip: "竖封面3:4", cls: "cover-ybR0xM", idx: 0 },
        { w: 150, h: 120, tip: "横封面4:3", cls: "cover-ybR0xM hcover-aQtDQg", idx: 1 },
      ];
    }
    return [{ w: 100, h: 100, tip: "", cls: "cover-single", idx: 0 }];
  };

  function makeDom() {
    const controlsSpec = makeControls();
    const controlEls = controlsSpec.map((spec) => {
      const img = { src: slotSrcs[spec.idx] };
      const tipEl = { textContent: spec.tip };
      const box = {
        className: spec.cls,
        textContent: spec.tip || "选择封面",
        getBoundingClientRect: () => makeRect(spec.w, spec.h, spec.idx * 200, 100),
        scrollIntoView() {},
        querySelector(sel) {
          if (sel === "img") return img;
          return null;
        },
        click() {
          clicks.push(`open-slot-${spec.idx}`);
          modalState.open = true;
          modalState.slotIdx = spec.idx;
          modalState.title =
            spec.w > spec.h * 1.1 ? "设置横封面" : spec.h > spec.w * 1.1 ? "设置竖封面" : "";
        },
      };
      return {
        className: "coverControl-mock",
        textContent: spec.tip || "选择封面",
        getBoundingClientRect: () => makeRect(spec.w, spec.h, spec.idx * 200, 100),
        querySelector(sel) {
          if (sel === "[class*='cover-']") return box;
          if (sel === "[class*='cover-tip']") return tipEl;
          if (sel === "img") return img;
          return null;
        },
      };
    });

    const fileInput = {
      accept: "image/*",
      __slot: () => modalState.slotIdx,
      parentElement: null,
    };
    fileInput.parentElement = {
      textContent: "点击上传文件或拖拽文件到这里",
      parentElement: null,
    };

    const modalEl = {
      textContent: `${modalState.title} 上传封面 完成`,
      querySelectorAll(sel) {
        if (sel.includes("input[type=file]")) return [fileInput];
        if (sel.includes("tab") || sel.includes("upload")) {
          return [
            {
              textContent: "上传封面",
              getBoundingClientRect: () => makeRect(80, 30),
              click() {
                clicks.push(`tab-upload-${modalState.slotIdx}`);
              },
            },
          ];
        }
        if (sel === "button,[role='button']") {
          return [
            {
              textContent: "完成",
              disabled: false,
              getBoundingClientRect: () => makeRect(90, 36),
              click() {
                clicks.push(`done-${modalState.slotIdx}`);
                uploadSeq += 1;
                slotSrcs[modalState.slotIdx] = `https://p0-creator-media-private.douyin.com/uploaded-${modalState.slotIdx}-${uploadSeq}.jpg`;
                modalState.open = false;
              },
            },
          ];
        }
        return [];
      },
    };

    return {
      querySelector(sel) {
        if (sel === ".dy-creator-content-modal-wrap") {
          return modalState.open ? modalEl : null;
        }
        return null;
      },
      querySelectorAll(sel) {
        if (sel === "[class*='coverControl']") return controlEls;
        if (sel === '[class*="cover"],[class*="Cover"]') {
          return controlEls.map((c) => c.querySelector("[class*='cover-']"));
        }
        if (sel === "button,[role='button']") return [];
        return [];
      },
    };
  }

  return {
    uploaded,
    clicks,
    async evaluate(fn, ...args) {
      global.document = makeDom();
      try {
        return await fn(...args);
      } finally {
        delete global.document;
      }
    },
    async evaluateHandle(fn, ...args) {
      global.document = makeDom();
      let el = null;
      try {
        el = await fn(...args);
      } finally {
        delete global.document;
      }
      return {
        asElement() {
          if (!el) return null;
          return {
            async uploadFile(filePath) {
              uploaded.push({ slotIdx: el.__slot(), filePath });
            },
          };
        },
      };
    },
    async waitForSelector() {
      if (!modalState.open) throw new Error("modal not open");
    },
    async waitForTimeout() {},
    async waitForFunction(fn, _opts, ...args) {
      global.document = makeDom();
      try {
        const ok = fn(...args);
        if (!ok) throw new Error("waitForFunction returned false");
      } finally {
        delete global.document;
      }
    },
  };
}

async function main() {
  const root = path.join(__dirname, "..");
  const outDir = path.join(root, "test/.cache");
  fs.mkdirSync(outDir, { recursive: true });
  const dyBundle = path.join(outDir, "dy-cover.cjs");
  await build({
    entryPoints: [path.join(root, "src/main/services/upLoad/dy.js")],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: dyBundle,
    external: ["electron"],
  });
  const { resolveDyCoverPaths, uploadDyCustomCover } = require(dyBundle);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mm-dy-cover-"));
  const fastOpts = {
    modalOpenWaitMs: 0,
    uploadTabWaitMs: 0,
    uploadPreviewWaitMs: 0,
    afterDoneWaitMs: 0,
    afterSkipPromptWaitMs: 0,
    verifyTimeoutMs: 1000,
    settleMs: 0,
    normalizeFn: async (p, size) => `${p}@${size.width}x${size.height}`,
  };

  try {
    // 1. resolveDyCoverPaths：3x4 与 4x3 互配 + 单图回退
    const pairDir = path.join(tmpDir, "pair");
    fs.mkdirSync(pairDir);
    const v34 = path.join(pairDir, "封面_3x4_1086x1448.png");
    const h43 = path.join(pairDir, "封面_4x3_1440x1080.png");
    fs.writeFileSync(v34, "v");
    fs.writeFileSync(h43, "h");

    assert.deepStrictEqual(resolveDyCoverPaths(v34), {
      verticalRaw: v34,
      horizontalRaw: h43,
      hasDedicatedHorizontal: true,
    });
    assert.deepStrictEqual(resolveDyCoverPaths(h43), {
      verticalRaw: v34,
      horizontalRaw: h43,
      hasDedicatedHorizontal: true,
    });

    const soloDir = path.join(tmpDir, "solo");
    fs.mkdirSync(soloDir);
    const solo = path.join(soloDir, "only_3x4.png");
    fs.writeFileSync(solo, "s");
    assert.deepStrictEqual(resolveDyCoverPaths(solo), {
      verticalRaw: solo,
      horizontalRaw: solo,
      hasDedicatedHorizontal: false,
    });
    console.log("resolveDyCoverPaths passed");

    // 2. 横屏视频（16:9）：slot[0] 为 横封面4:3，slot[1] 为 竖封面3:4
    const hPage = createFakeDyPage("horizontal");
    await uploadDyCustomCover(hPage, v34, fastOpts);
    assert.deepStrictEqual(hPage.uploaded, [
      { slotIdx: 0, filePath: `${h43}@1440x1080` },
      { slotIdx: 1, filePath: `${v34}@1080x1440` },
    ]);
    console.log("horizontal dual-slot upload passed");

    // 3. 竖屏视频（9:16）：有 4:3 兄弟图 → 双槽全传
    const vPageWith43 = createFakeDyPage("vertical");
    await uploadDyCustomCover(vPageWith43, v34, fastOpts);
    assert.deepStrictEqual(vPageWith43.uploaded, [
      { slotIdx: 0, filePath: `${v34}@1080x1440` },
      { slotIdx: 1, filePath: `${h43}@1440x1080` },
    ]);

    // 4. 竖屏视频（9:16）：无 4:3 兄弟图 → 只传竖封面
    const vPageSolo = createFakeDyPage("vertical");
    await uploadDyCustomCover(vPageSolo, solo, fastOpts);
    assert.deepStrictEqual(vPageSolo.uploaded, [
      { slotIdx: 0, filePath: `${solo}@1080x1440` },
    ]);
    console.log("vertical cover upload passed");

    // 5. 未知单槽位兜底 → 只传 3:4
    const sPage = createFakeDyPage("single");
    await uploadDyCustomCover(sPage, solo, fastOpts);
    assert.deepStrictEqual(sPage.uploaded, [
      { slotIdx: 0, filePath: `${solo}@1080x1440` },
    ]);
    console.log("single slot fallback passed");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("test-dy-cover passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
