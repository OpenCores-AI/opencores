#!/usr/bin/env node
// Low power mode, for long outages: `opencores lowpower on|off|status` and the switch in the
// app both end up here. Turning it on records the choice in config.json, stops lending to the
// hive and stops the telemetry heartbeat (remembering how they were, to put them back). The
// app reads the flag and, while it is on: does not ask the hive, does not run scheduled
// tasks, switches Research and map downloads off, answers in Quick effort with a shorter
// limit, and polls less. Learning (learn/) never runs in low power mode: turning it on also
// stops a learning run in progress (it saves its place and gives the model back).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const home = () => process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
const file = () => path.join(home(), "config.json");

function read() {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf8"));
  } catch {
    return {};
  }
}
function write(cfg) {
  fs.mkdirSync(home(), { recursive: true, mode: 0o700 });
  const tmp = file() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file());
}

/** Tells a running hive daemon right away; it also picks the change up from the file. */
async function tellDaemon(cfg, lend, telemetry) {
  const base = `http://127.0.0.1:${cfg.hive?.controlPort || 8792}`;
  const post = (p, body) =>
    fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) })
      .then((r) => r.body?.cancel())
      .catch(() => {});
  await Promise.all([post("/lend", { lend }), post("/telemetry", { enabled: telemetry })]);
}

/** Stops a learning run in progress, if any. Quiet when Python or the engine is not there. */
function stopLearning() {
  // From the command line this file sits in scripts/; inside the app's server bundle it does not,
  // and the working directory is the app folder.
  let root = process.cwd();
  try {
    const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
    if (fs.existsSync(path.join(here, "learn", "__main__.py"))) root = here;
  } catch {}
  if (!fs.existsSync(path.join(root, "learn", "__main__.py"))) return;
  try {
    spawnSync(process.env.OPENCORES_PYTHON || "python3", ["-m", "learn", "--json", "stop"], {
      cwd: root,
      env: { ...process.env, OPENCORES_HOME: home() },
      stdio: "ignore",
      timeout: 15000,
    });
  } catch {}
}

export async function setLowPower(on) {
  const cfg = read();
  cfg.hive = { ...(cfg.hive || {}) };
  cfg.telemetry = { ...(cfg.telemetry || {}) };
  if (on && !cfg.lowPower) {
    cfg.lowPowerRestore = { lend: cfg.hive.lend !== false, telemetry: cfg.telemetry.enabled !== false };
    cfg.hive.lend = false;
    cfg.telemetry.enabled = false;
    cfg.lowPower = true;
  } else if (!on && cfg.lowPower) {
    const back = cfg.lowPowerRestore || { lend: true, telemetry: true };
    cfg.hive.lend = back.lend;
    cfg.telemetry.enabled = back.telemetry;
    delete cfg.lowPowerRestore;
    cfg.lowPower = false;
  }
  write(cfg);
  if (cfg.lowPower) stopLearning();
  await tellDaemon(cfg, cfg.hive.lend !== false, cfg.telemetry.enabled !== false);
  return cfg.lowPower === true;
}

export const isLowPower = () => read().lowPower === true;

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const arg = process.argv[2];
  if (arg === "on" || arg === "off") await setLowPower(arg === "on");
  console.log(isLowPower() ? "on" : "off");
}
