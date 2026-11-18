#!/usr/bin/env node
// Reads and writes ~/.opencores/config.json for the CLI and the installer.
// Usage: config.mjs init | get <key> | set <key> <value>      (keys may be dotted: hive.enabled)
// Defaults must stay in sync with lib/server/config.ts.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const home = process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
const file = path.join(home, "config.json");

function load() {
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  return {
    modelBaseUrl: "http://127.0.0.1:8791/v1",
    modelName: "core",
    modelPath: "",
    contextSize: 16384,
    apiKey: "oc-" + crypto.randomBytes(24).toString("hex"),
    lang: "en",
    emergencyCountry: "",
    pendingPacks: [],
    ...raw,
    lock: { enabled: false, salt: "", hash: "", ...(raw.lock || {}) },
    code: { timeoutSec: 120, maxSteps: 12, ...(raw.code || {}) },
    hive: { enabled: true, askWhenStuck: true, controlPort: 8792, bootstrap: [], ...(raw.hive || {}) },
    maps: { planetUrl: "", maxAreaGb: 10, ...(raw.maps || {}) },
    telemetry: { enabled: true, registryUrl: "", explorerUrl: "", ...(raw.telemetry || {}) },
    update: { auto: false, repoUrl: "", ...(raw.update || {}) },
    legal: { terms: "", usagePolicy: "", disclaimer: "", acceptedAt: "", ...(raw.legal || {}) },
    learn: { asked: false, ...(raw.learn || {}) },
  };
}

function save(cfg) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}

const [cmd, key, value] = process.argv.slice(2);
const cfg = load();

if (cmd === "init") {
  save(cfg); // keeps existing values, fills in missing ones (including the API key)
} else if (cmd === "get" && key) {
  let v = cfg;
  for (const part of key.split(".")) v = v == null ? undefined : v[part];
  if (v === undefined) process.exit(1);
  console.log(typeof v === "object" ? JSON.stringify(v) : String(v));
} else if (cmd === "set" && key && value !== undefined) {
  let parsed = value;
  if (value === "true") parsed = true;
  else if (value === "false") parsed = false;
  else if (/^\d+$/.test(value)) parsed = Number(value);
  else if (/^\[.*\]$/.test(value)) {
    try {
      parsed = JSON.parse(value);
    } catch {}
  }
  const parts = key.split(".");
  let target = cfg;
  for (const part of parts.slice(0, -1)) target = target[part] ??= {};
  target[parts[parts.length - 1]] = parsed;
  save(cfg);
} else {
  console.error("Usage: config.mjs init | get <key> | set <key> <value>");
  process.exit(2);
}
