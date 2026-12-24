"use strict";

/**
 * 验证 B 站扩展能力（参与话题 / 分区 / 合集优雅兼容）：
 * 1. CLI / HTTP / platformOptions.blbl 参数解析与非 B 站平台忽略
 * 2. parseBlblTopicCandidates 解析与去重
 * 3. selectBlblTopic：页内推荐快选、弹窗精准匹配、过滤垃圾模糊词
 * 4. trySelectBlblCollection：账号未达 Lv2 未开通时优雅跳过
 * 5. scheduledPublish：buildTaskPayloadFromRecord 透传 blblTopic / blblZone
 */

require("@babel/register")({
  extensions: [".js"],
  ignore: [/node_modules/],
  presets: [["@babel/preset-env", { targets: { node: "20" }, modules: "commonjs" }]],
});

const path = require("path");
const fs = require("fs");
const assert = require("assert");
const { buildSync } = require("esbuild");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "test/.cache");
fs.mkdirSync(outDir, { recursive: true });

const {
  parsePublishArgs,
  publishBodyToArgv,
  parseMultiPublishRequest,
} = require("../src/main/cli/parsePublishArgs");

const extrasOut = path.join(outDir, "blblExtras.cjs");
buildSync({
  entryPoints: [path.join(root, "src/main/services/upLoad/blblExtras.js")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: extrasOut,
  external: ["electron"],
});
const {
  parseBlblTopicCandidates,
  selectBlblTopic,
  trySelectBlblCollection,
} = require(extrasOut);

const { buildTaskPayloadFromRecord } = require("../src/main/services/scheduledPublish");

// ---------- 1. 参数解析 ----------
{
  const r = parsePublishArgs([
    "-p", "blbl",
    "--phone", "13800138000",
    "-f", "./v.mp4",
    "-t", "测试标题",
    "--blbl-topic", "B站AI无限竞技场,AI大模型",
    "--blbl-zone", "科技数码",
  ]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.value.blblTopic, "B站AI无限竞技场,AI大模型");
  assert.strictEqual(r.value.blblZone, "科技数码");
}

{
  // 非 B 站平台忽略 blbl 专属参数
  const r = parsePublishArgs([
    "-p", "dy",
    "--phone", "13800138000",
    "-f", "./v.mp4",
    "-t", "测试标题",
    "--blbl-topic", "B站AI无限竞技场",
    "--blbl-zone", "科技数码",
  ]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.value.blblTopic, "");
  assert.strictEqual(r.value.blblZone, "");
}

{
  // HTTP body + platformOptions.blbl + 多平台透传
  const argv = publishBodyToArgv({
    platform: "blbl",
    phone: "13800138000",
    file: "./v.mp4",
    title: "标题",
    platformOptions: { blbl: { topic: ["B站AI无限竞技场", "AI大模型"], zone: "人工智能" } },
  });
  assert.ok(argv.includes("--blbl-topic"));
  assert.strictEqual(argv[argv.indexOf("--blbl-topic") + 1], "B站AI无限竞技场,AI大模型");
  assert.ok(argv.includes("--blbl-zone"));
  assert.strictEqual(argv[argv.indexOf("--blbl-zone") + 1], "人工智能");

  const multi = parseMultiPublishRequest({
    platforms: ["blbl", "dy"],
    phone: "13800138000",
    file: "./v.mp4",
    title: "标题",
    blblTopic: "AI大模型",
    blblZone: "科技数码",
  });
  assert.strictEqual(multi.ok, true);
  assert.strictEqual(multi.value[0].blblTopic, "AI大模型");
  assert.strictEqual(multi.value[0].blblZone, "科技数码");
  assert.strictEqual(multi.value[1].blblTopic, "");
  assert.strictEqual(multi.value[1].blblZone, "");
}

// ---------- 2. parseBlblTopicCandidates ----------
assert.deepStrictEqual(
  parseBlblTopicCandidates("B站AI无限竞技场, AI大模型，AI大模型 | 本地搭建大模型"),
  ["B站AI无限竞技场", "AI大模型", "本地搭建大模型"]
);
assert.deepStrictEqual(parseBlblTopicCandidates([" AI大模型 ", "", "AI大模型"]), ["AI大模型"]);
assert.deepStrictEqual(parseBlblTopicCandidates(""), []);

// ---------- 3. scheduledPublish ----------
{
  const payload = buildTaskPayloadFromRecord({
    pt: "哔哩哔哩",
    phone: "13800138000",
    partition: "persist:13800138000哔哩哔哩",
    filePath: "/tmp/v.mp4",
    bt: "标题",
    blblTopic: "B站AI无限竞技场",
    blblZone: "人工智能",
  });
  assert.strictEqual(payload.data.blblTopic, "B站AI无限竞技场");
  assert.strictEqual(payload.data.blblZone, "人工智能");
}

function makeSeqPage(responses) {
  let idx = 0;
  return {
    waitForTimeout: async () => {},
    evaluate: async () => {
      const r = responses[Math.min(idx, responses.length - 1)];
      idx += 1;
      return r;
    },
  };
}

(async () => {
  // 3a. 页内推荐快选
  {
    const res = await selectBlblTopic(
      makeSeqPage([{ kw: "B站AI无限竞技场", chosen: "B站AI无限竞技场", already: false }]),
      "B站AI无限竞技场,AI大模型"
    );
    assert.deepStrictEqual(res, {
      status: "selected",
      mode: "inline",
      keyword: "B站AI无限竞技场",
      chosen: "B站AI无限竞技场",
    });
  }

  // 3b. 弹窗搜索：第一个无精准匹配，第二个命中
  {
    const res = await selectBlblTopic(
      makeSeqPage([
        null, // inline miss
        true, // opened modal
        true, // modal ready
        undefined, // write kw 1
        { state: "not_found" }, // kw 1 no exact/startsWith/includes match
        undefined, // write kw 2
        { state: "picked", chosen: "AI大模型" }, // kw 2 hit
        undefined, // click confirm
      ]),
      "LM Studio,AI大模型",
      { searchWaitMs: 400, searchPollMs: 400 }
    );
    assert.deepStrictEqual(res, {
      status: "selected",
      mode: "search",
      keyword: "AI大模型",
      chosen: "AI大模型",
    });
  }

  // 3c. 全部无匹配 → 关弹窗返回 not_found（不误选无关词）
  {
    const res = await selectBlblTopic(
      makeSeqPage([
        null, // inline miss
        true, // open modal
        true, // ready
        undefined, // write kw 1
        { state: "not_found" }, // filtered out garbage like "Heaven studio"
        true, // close modal
      ]),
      "LM Studio",
      { searchWaitMs: 400, searchPollMs: 400 }
    );
    assert.strictEqual(res.status, "not_found");
    assert.deepStrictEqual(res.tried, ["LM Studio"]);
  }

  // 4. 合集未达 Lv2 未开通 → 优雅跳过
  {
    const res = await trySelectBlblCollection(
      makeSeqPage([{ status: "unsupported", reason: "account_level" }]),
      "AI工具实操"
    );
    assert.deepStrictEqual(res, { status: "unsupported", reason: "account_level" });
  }

  console.log("blbl-extras: 全部断言通过");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
