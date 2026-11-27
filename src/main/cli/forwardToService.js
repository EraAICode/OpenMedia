"use strict";

import path from "path";
import http from "http";
import { BuiltInServerPort } from "../config/const.js";

/**
 * 桌面端与命令行共用一个发布服务：桌面端开着时，命令行把已解析的发布参数
 * 交给桌面端进程里的同一个服务执行（同一份登录数据、同一个按账号的任务队列），
 * 不再另起进程抢 Cookie 库。桌面端没开时返回 null，由调用方本进程执行。
 * 设 MM_CLI_LOCAL=1 可强制本进程执行。
 */
export function forwardToRunningService(route, payload, { timeoutMs } = {}) {
  if (process.env.MM_CLI_LOCAL === "1") return Promise.resolve(null);
  const body = JSON.stringify(payload);
  const origin = `http://127.0.0.1:${BuiltInServerPort}`;
  return new Promise((resolve) => {
    let connected = false;
    const req = http.request(
      {
        host: "127.0.0.1",
        port: BuiltInServerPort,
        path: route,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Origin: origin,
        },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (text += c));
        res.on("end", () => {
          // 老版本桌面端没有该接口：回退本进程执行
          if (res.statusCode === 404) return resolve(null);
          try {
            const json = JSON.parse(text);
            // 未知路由的兜底返回 200 { error: 404 }
            if (json && json.error === 404) return resolve(null);
            resolve(json);
          } catch (_) {
            resolve({ exitCode: 1, message: `桌面端服务返回异常: ${text.slice(0, 200)}` });
          }
        });
      }
    );
    req.on("socket", (s) => s.on("connect", () => (connected = true)));
    if (timeoutMs) req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", (e) => {
      // 连不上 = 桌面端没开，本进程执行；已连上后出错则如实报失败，避免重复发布
      if (!connected) return resolve(null);
      resolve({ exitCode: 1, message: `桌面端服务调用失败: ${e && e.message}` });
    });
    req.end(body);
  });
}

/** 把命令行里的相对路径转成绝对路径（桌面端进程工作目录不同） */
export function absolutizePublishPaths(v) {
  const out = { ...v };
  for (const k of ["file", "cover", "dir"]) {
    if (out[k] && !/^https?:\/\//i.test(out[k])) out[k] = path.resolve(out[k]);
  }
  return out;
}
