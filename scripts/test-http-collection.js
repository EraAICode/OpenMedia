/**
 * HTTP /publish 合集参数测试：body.collection（别名 mix）必须转成 --collection，
 * 否则经 HTTP 发布时合集会被静默丢弃（CLI 已支持，HTTP 曾漏映射）。
 */
"use strict";

require("@babel/register")({
  extensions: [".js"],
  ignore: [/node_modules/],
  presets: [["@babel/preset-env", { targets: { node: "20" }, modules: "commonjs" }]],
});

const assert = require("assert");
const { publishBodyToArgv, parsePublishRequest, parseMultiPublishRequest } = require("../src/main/cli/parsePublishArgs");

const base = { platform: "ks", file: "/tmp/a.mp4", title: "t", phone: "p" };

const argv = publishBodyToArgv({ ...base, collection: "电脑怎么配" });
const i = argv.indexOf("--collection");
assert.ok(i >= 0, "collection 应映射为 --collection");
assert.strictEqual(argv[i + 1], "电脑怎么配");

const argv2 = publishBodyToArgv({ ...base, mix: "成本怎么算" });
assert.strictEqual(argv2[argv2.indexOf("--collection") + 1], "成本怎么算", "mix 别名");

assert.ok(!publishBodyToArgv(base).includes("--collection"), "未传不应出现");

const single = parsePublishRequest({ ...base, collection: "电脑怎么配" });
const sv = single.value || single.opts || single;
assert.strictEqual(JSON.stringify(single).includes("电脑怎么配"), true, "单平台解析结果应带合集");

const multi = parseMultiPublishRequest({ ...base, platform: undefined, platforms: ["ks", "tt"], collection: "电脑怎么配" });
assert.ok(JSON.stringify(multi).split("电脑怎么配").length - 1 >= 2, "多平台每个目标都应带合集");

console.log("test-http-collection passed");
