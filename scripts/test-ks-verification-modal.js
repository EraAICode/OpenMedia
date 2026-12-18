const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ksSource = fs.readFileSync(
  path.join(__dirname, "../src/main/services/upLoad/ks.js"),
  "utf8"
);
const puppeteerFileSource = fs.readFileSync(
  path.join(__dirname, "../src/main/services/puppeteerFile.js"),
  "utf8"
);

// 1. 验证文本匹配逻辑（从 ks.js 提取同款特征词）
const signals = [
  "快手APP，扫码验证",
  "打开快手App扫一扫",
  "扫码验证",
  "安全验证",
  "滑动验证",
  "滑块验证",
  "人机验证",
];
function matchKsVerificationModalText(text) {
  const s = String(text || "");
  for (const kw of signals) {
    if (s.includes(kw)) return kw;
  }
  return null;
}

assert.strictEqual(
  matchKsVerificationModalText("快手APP，扫码验证\n打开快手App扫一扫，开始验证"),
  "快手APP，扫码验证"
);
assert.strictEqual(
  matchKsVerificationModalText("请先完成扫码验证后继续发布"),
  "扫码验证"
);
assert.strictEqual(
  matchKsVerificationModalText("系统检测到异常，请完成安全验证"),
  "安全验证"
);
assert.strictEqual(
  matchKsVerificationModalText("作者声明 为作品添加补充说明 内容为AI生成"),
  null
);

// 2. 验证 ks.js 已包含验证弹窗检测、居中滚动与 noRetry 阻断
assert.ok(
  ksSource.includes("export async function detectKsVerificationModal"),
  "ks.js should export detectKsVerificationModal"
);
assert.ok(
  ksSource.includes("scrollIntoView"),
  "ks.js should scrollIntoView before clicking statement trigger"
);
assert.ok(
  ksSource.includes("noRetry: true"),
  "ks.js should pass noRetry: true when verification modal is detected"
);

// 3. 验证 puppeteerFile.js 支持 failurePayload.noRetry 跳过剩余重试
assert.ok(
  puppeteerFileSource.includes("failurePayload && failurePayload.noRetry"),
  "puppeteerFile.js should stop retrying when failurePayload.noRetry is true"
);

console.log("✅ test-ks-verification-modal passed");
