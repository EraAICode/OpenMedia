/**
 * 图文发布参数测试：--images / --music 解析、HTTP body 映射、图片目录解析与校验。
 */
"use strict";

require("@babel/register")({
  extensions: [".js"],
  ignore: [/node_modules/],
  presets: [["@babel/preset-env", { targets: { node: "20" }, modules: "commonjs" }]],
});

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { parsePublishArgs, publishBodyToArgv } = require("../src/main/cli/parsePublishArgs");
const { resolvePublishImages } = require("../src/main/services/publishVideo");
const { parseMusicSpec, normalizeMusicText } = require("../src/main/services/upLoad/imageMusic");

const base = ["-p", "ks", "--phone", "p", "-t", "标题"];

let r = parsePublishArgs([...base, "--images", "/tmp/a", "--music", "简单的喜悦-SimplePleasures|Spark Music"]);
assert.ok(r.ok, r.error);
assert.strictEqual(r.value.images, "/tmp/a");
assert.strictEqual(r.value.music, "简单的喜悦-SimplePleasures|Spark Music");

r = parsePublishArgs([...base, "--images", "/tmp/a", "-f", "/tmp/v.mp4"]);
assert.ok(!r.ok, "--images 与 -f 互斥");

r = parsePublishArgs([...base]);
assert.ok(!r.ok && /--images/.test(r.error), "缺少 -f 与 --images 时报错并提示 --images");

const argv = publishBodyToArgv({ platform: "ks", phone: "p", title: "t", images: ["/a/1.jpg", "/a/2.jpg"], music: "x|y" });
assert.ok(/^\/a\/1\.jpg[\n,]\/a\/2\.jpg$/.test(argv[argv.indexOf("--images") + 1]), "图片数组映射为换行或逗号分隔");
assert.strictEqual(argv[argv.indexOf("--music") + 1], "x|y");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "om-images-"));
for (const f of ["10.jpg", "2.jpg", "1.png", "note.txt", ".hidden.jpg"]) fs.writeFileSync(path.join(dir, f), "x");
let ri = resolvePublishImages(dir);
assert.ok(ri.ok);
assert.deepStrictEqual(ri.images.map((f) => path.basename(f)), ["1.png", "2.jpg", "10.jpg"], "按文件名数字顺序、只取图片、跳过隐藏文件");
ri = resolvePublishImages(`${path.join(dir, "2.jpg")},${path.join(dir, "1.png")}`);
assert.deepStrictEqual(ri.images.map((f) => path.basename(f)), ["2.jpg", "1.png"], "列表保持给定顺序");
assert.ok(!resolvePublishImages(path.join(dir, "missing.jpg")).ok, "不存在的图片报错");
assert.ok(!resolvePublishImages(path.join(dir, "note.txt")).ok, "非图片报错");

assert.deepStrictEqual(parseMusicSpec("大鱼(纯音乐)|周深"), { title: "大鱼(纯音乐)", artist: "周深" });
assert.deepStrictEqual(parseMusicSpec("只有歌名"), { title: "只有歌名", artist: "" });
assert.strictEqual(parseMusicSpec(""), null);
assert.deepStrictEqual(parseMusicSpec("More of My Time (Lofi)|Muspace Lofi|More of My Time"), { title: "More of My Time (Lofi)", artist: "Muspace Lofi", query: "More of My Time" });
assert.strictEqual(normalizeMusicText("简单的喜悦 - Simple Pleasures"), normalizeMusicText("简单的喜悦-SimplePleasures"));

console.log("test-publish-images-args passed");
