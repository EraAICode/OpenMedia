"use strict";

import fs from "fs";
import os from "os";
import path from "path";

const LEGACY_CONFIG_NAME = [".matrix", "media"].join("");
const LEGACY_DISABLE_ENV = ["MATRIXMEDIA", "DISABLE_TELEMETRY"].join("_");

function defaultConfigDir() {
  const primary = path.join(os.homedir(), ".openmedia");
  if (fs.existsSync(primary)) return primary;
  const legacy = path.join(os.homedir(), LEGACY_CONFIG_NAME);
  return fs.existsSync(legacy) ? legacy : primary;
}

export function getTelemetryPreference({
  configDir = defaultConfigDir(),
  env = process.env,
} = {}) {
  const enforcedByEnvironment = Boolean(
    String(env.OPENMEDIA_DISABLE_TELEMETRY || env[LEGACY_DISABLE_ENV] || "").trim()
  );
  const disabledByFile = fs.existsSync(path.join(configDir, "no-telemetry"));
  return { enabled: !enforcedByEnvironment && !disabledByFile, enforcedByEnvironment };
}

/** GUI 与 CLI 共用 no-telemetry 文件，不创建第二份隐私设置。 */
export function setTelemetryEnabled(enabled, options = {}) {
  if (typeof enabled !== "boolean") throw new Error("统计开关必须是布尔值");
  const configDir = options.configDir || defaultConfigDir();
  const preference = getTelemetryPreference({ ...options, configDir });
  if (enabled && preference.enforcedByEnvironment) {
    throw new Error("环境变量已禁用匿名统计，请先移除 OPENMEDIA_DISABLE_TELEMETRY");
  }
  const marker = path.join(configDir, "no-telemetry");
  if (enabled) {
    try {
      fs.unlinkSync(marker);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  } else {
    fs.mkdirSync(configDir, { recursive: true });
    // 已存在时保留用户自己写入的内容。
    fs.closeSync(fs.openSync(marker, "a"));
  }
  return getTelemetryPreference({ ...options, configDir });
}
