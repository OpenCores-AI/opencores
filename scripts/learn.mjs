#!/usr/bin/env node
// `opencores learn status|on|off|run|pause|resume|rollback [version]|history|dry-run`, and shared learning:
// `opencores learn share on|off|status`, `receive on|off devices|friends|project`, `receive status|run`,
// `pair [code]`, `devices` (learn/SHARED-LEARNING.md; pairing talks to the hive daemon's control API),
// and contribution: `contribute status|preview|on|off|tier 1|2|send|forget|log|rotate` (learn/CONTRIBUTION.md).
// Maintainer only: `maintainer keygen|pubkey|sign|verify` (docs/MAINTAINER-KEY.md, hive/bin/maintainer.mjs).
// Runs the learning engine (learn/, `python3 -m learn --json ...`) and prints its answers in the
// interface language (keys cli.learn* and learn.* in lib/i18n/locales). The engine's own reasons
// in the history are English, like the server's error messages.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { message } from "./msg.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
const PY = process.env.OPENCORES_PYTHON || "python3";
const say = (key, ...values) => console.log(message(key, ...values));

/** Runs one engine command; returns { code, data }. inherit: let the engine's output through. */
function engine(args, { timeout = 0 } = {}) {
  const res = spawnSync(PY, ["-m", "learn", "--json", ...args], {
    cwd: ROOT,
    env: { ...process.env, OPENCORES_HOME: HOME },
    encoding: "utf8",
    timeout: timeout || undefined,
    maxBuffer: 16 << 20,
  });
  if (res.error && res.error.code === "ENOENT") {
    say("cli.learnNoPython");
    process.exit(1);
  }
  let data = null;
  try {
    data = JSON.parse(String(res.stdout || "").trim().split("\n").pop());
  } catch {}
  return { code: res.status ?? 1, data };
}

const reason = (r) => {
  const key = `learn.reason.${r.code}`;
  const text = message(key);
  return text === key ? r.text : text;
};
const outcome = (o) => (o ? message(`learn.outcome.${o}`) : "");

function stateLine(s) {
  if (!s.enabled) return message("learn.stateOff");
  if (s.paused) return message("learn.stateWaiting").replace("{reason}", message("learn.reason.paused"));
  const p = s.progress || {};
  if (s.running_pid) return p.generation ? message("learn.stateWorking").replace("{generation}", p.generation) : message("learn.stateRunning");
  if (!s.conditions?.ok && s.conditions?.reasons?.length) return message("learn.stateWaiting").replace("{reason}", reason(s.conditions.reasons[0]));
  return message("learn.stateIdle");
}

function showStatus() {
  const { data: s } = engine(["status"]);
  if (!s) return 1;
  say("cli.learnState", stateLine(s));
  say("cli.learnInUse", s.active?.generation || message("learn.shipped"));
  if (s.last_report?.outcome) say("cli.learnLast", outcome(s.last_report.outcome));
  if (s.pack?.error) say("cli.learnNoPack", s.model?.name || "-");
  else if (s.pack?.placeholder) say("learn.placeholderPack");
  if (s.enabled && s.setup && !s.setup.ready && s.setup.state !== "running" && s.setup.download_gb) say("cli.learnSetup", String(s.setup.download_gb), String(s.setup.minutes));
  return 0;
}

/** After switching on: downloads the training tools once, in the foreground, saying how big and how long. */
function setupIfNeeded() {
  const { data: s } = engine(["status"]);
  if (!s || s.setup?.ready || !["mlx", "torch"].includes(s.backend) || s.setup?.state === "running") return 0;
  say("cli.learnSetup", String(s.setup.download_gb), String(s.setup.minutes));
  const res = engine(["setup"]);
  if (res.data?.ready) {
    say("cli.learnSetupDone");
    return 0;
  }
  say("cli.learnSetupFailed", res.data?.log || res.data?.error || "?");
  return 1;
}

function history() {
  const { data } = engine(["history", "--verify", "--limit", "50"]);
  if (!data) return 1;
  for (const e of data.entries) {
    const when = new Date(e.time * 1000).toISOString().slice(0, 16).replace("T", " ");
    const scores = Object.entries(e.scores || {})
      .filter(([, v]) => v.role === "required")
      .map(([a, v]) => `${a} ${Math.round(v.before * 100)}->${Math.round(v.after * 100)}`)
      .join(", ");
    console.log(`${when}  ${message(`learn.kind.${e.kind}`).padEnd(20)} ${(e.generation || message("learn.shipped")).padEnd(10)} ${scores}`);
  }
  if (!data.entries.length) say("learn.nothingYet");
  if (data.verify?.ok) say("cli.learnHistoryOk");
  else if (data.verify) say("cli.learnHistoryBad", data.verify.problems[0] || "");
  return data.verify && !data.verify.ok ? 1 : 0;
}

// ---- contribution (learn/contribute.py) ----

function contributeStatus() {
  const { data: s } = engine(["contribute", "status"]);
  if (!s) return 1;
  say("cli.contributeState", yesNo(s.on), yesNo(s.tier2));
  say("cli.contributeCounts", String((s.waiting?.tier1 || 0) + (s.waiting?.tier2 || 0)), String(s.sent_items || 0));
  if (s.available) say("cli.contributeServer", s.server);
  else say("cli.contributeNoServer");
  if (s.installation) say("cli.contributeId", s.installation);
  if (s.deletion_pending) say("cli.contributeForgetPending");
  say("cli.contributeLog", s.log_file);
  return 0;
}

function contribute(action, value) {
  switch (action || "status") {
    case "status":
      return contributeStatus();
    case "on":
    case "off":
      engine(["contribute", action]);
      return contributeStatus();
    case "tier": {
      if (value !== "1" && value !== "2") break;
      const { code, data } = engine(["contribute", "tier", value]);
      if (code !== 0) {
        console.error(data?.error || "");
        return 1;
      }
      if (value === "2") console.log(message("contribute.tier2Warn"));
      return contributeStatus();
    }
    case "preview": {
      const { data } = engine(["contribute", "preview"], { timeout: 120_000 });
      if (!data) return 1;
      if (!data.on) say("cli.contributeIsOff");
      else if (!data.payload?.items?.length) say("cli.contributeNothing");
      else console.log(JSON.stringify(data.payload, null, 2));
      return 0;
    }
    case "send": {
      const { data } = engine(["contribute", "send"], { timeout: 120_000 });
      if (!data) return 1;
      if (data.status === "sent") say("cli.contributeSent", String(data.sent));
      else if (data.status === "no_server") say("cli.contributeNoServer");
      else if (data.status === "off") say("cli.contributeIsOff");
      else if (data.status === "empty") say("cli.contributeNothing");
      else say("cli.contributeRetry", data.error || data.status);
      return data.status === "sent" || data.status === "empty" ? 0 : 2;
    }
    case "forget": {
      const { data } = engine(["contribute", "forget"], { timeout: 120_000 });
      if (!data) return 1;
      say(data.ok ? "cli.contributeForgot" : "cli.contributeForgetPending");
      return data.ok ? 0 : 2;
    }
    case "log": {
      const { data } = engine(["contribute", "log", "--limit", "50", ...(value === "full" ? ["--full"] : [])]);
      if (!data) return 1;
      if (!data.batches?.length) say("cli.contributeNothingSent");
      for (const b of data.batches || []) console.log(value === "full" ? JSON.stringify(b) : `${new Date(b.time * 1000).toLocaleString()}  ${b.items}  ${b.refused ? "refused: " + b.refused : b.batch}`);
      say("cli.contributeLog", data.file);
      return 0;
    }
    case "rotate": {
      const { data } = engine(["contribute", "rotate"]);
      if (!data) return 1;
      say("cli.contributeId", data.id);
      return 0;
    }
  }
  say("cli.contributeUsage");
  return 2;
}

// ---- shared learning ----

const yesNo = (v) => message(v ? "cli.learnOn1" : "cli.learnOff1");
const groupName = (g) => message(`learn.share.group.${g}`);

/** One call to the hive daemon's control API on 127.0.0.1; null when it is not running. */
async function hive(p, body) {
  let port = 8792;
  try {
    port = JSON.parse(fs.readFileSync(path.join(HOME, "config.json"), "utf8")).hive?.controlPort || 8792;
  } catch {}
  try {
    const res = await fetch(`http://127.0.0.1:${port}${p}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return null;
  }
}

async function shareStatus() {
  const { data: s } = engine(["share", "status"]);
  if (!s) return 1;
  const r = s.switches.receive;
  say("cli.learnShareState", yesNo(s.switches.share), yesNo(r.devices), yesNo(r.friends), yesNo(r.project));
  if (s.offer) say("cli.learnOffering", s.offer.generation, String((await hive("/learn/status"))?.data?.offer?.adoptedBy ?? 0));
  for (const n of (s.notices || []).slice(-3)) console.log(message(`learn.share.notice.${n.kind}`).replace("{name}", n.name || message("learn.share.unnamed")).replace("{generation}", n.generation || ""));
  if (!s.received?.length) say("cli.learnReceivedNone");
  for (const e of (s.received || []).slice(-10)) {
    const when = new Date(e.time * 1000).toISOString().slice(0, 16).replace("T", " ");
    console.log(`${when}  ${message(e.kind === "adopt" ? "learn.share.kept" : "learn.share.discarded")}  ${message("learn.share.from").replace("{name}", e.name || "?").replace("{group}", groupName(e.group))}`);
  }
  return 0;
}

async function shareSet(key, on) {
  const res = engine(["share", "set", key, on ? "on" : "off"], { timeout: 120_000 });
  if (res.code !== 0) {
    console.error(res.data?.error || "failed");
    return 1;
  }
  if (key === "share") say(on ? "cli.learnShareOn" : "cli.learnShareOff");
  else say(on ? "cli.learnReceiveOn" : "cli.learnReceiveOff", groupName(key));
  // The warning shown next to the switch in the app, so the choice is made knowingly here too.
  if (on) console.log(message(`learn.share.${key === "share" ? "share" : key}Warn`));
  if (!(await hive("/learn/sync", {}))) say("cli.learnHiveDown");
  return 0;
}

async function pair(code) {
  if (!code) {
    const res = await hive("/learn/pair/start", {});
    if (!res) return say("cli.learnHiveDown"), 1;
    if (res.status !== 200) return say("cli.learnPairFailed", res.data.error || String(res.status)), 1;
    say("cli.learnPairCode", res.data.code);
    say("cli.learnPairLong", res.data.longCode);
    return 0;
  }
  const res = await hive("/learn/pair/join", { code });
  if (!res) return say("cli.learnHiveDown"), 1;
  if (res.status !== 200) {
    const e = res.data.error;
    say("cli.learnPairFailed", e === "bad_code" || e === "invalid_code" ? message("learn.share.badCode") : e === "device_not_found" ? message("learn.share.notFound") : e === "device_unreachable" ? message("learn.share.unreachable") : e || String(res.status));
    return 1;
  }
  say("cli.learnPaired", res.data.device.name || message("learn.share.unnamed"));
  return 0;
}

async function devices() {
  const res = await hive("/learn/status");
  if (!res) return say("cli.learnHiveDown"), 1;
  if (!res.data.devices?.length) say("cli.learnNoDevices");
  for (const d of res.data.devices || []) console.log(`${d.online ? "*" : " "} ${(d.name || message("learn.share.unnamed")).padEnd(24)} ${d.peerId}`);
  return 0;
}

const [cmd = "status", arg, arg2] = process.argv.slice(2);
let code = 0;
switch (cmd) {
  case "status":
    code = showStatus();
    break;
  case "on":
    engine(["on"]);
    say("cli.learnOn");
    code = setupIfNeeded();
    break;
  case "off":
    engine(["off"]);
    say("cli.learnOff");
    break;
  case "pause":
    engine(["pause"]);
    say("cli.learnPaused");
    break;
  case "resume":
    engine(["resume"]);
    say("cli.learnResumed");
    break;
  case "run": {
    say("cli.learnRunning");
    const { data } = engine(["run", "--now"]);
    if (!data) code = 1;
    else if (data.status === "busy") say("cli.learnBusy");
    else if (data.status === "waiting") say("cli.learnWaiting", data.reasons.map(reason).join(", "));
    else if (data.status === "error") {
      console.error(data.error);
      code = 1;
    } else if (data.status === "finished") say("cli.learnLast", outcome(data.outcome));
    else say("cli.learnState", data.stopped_because || message("learn.stateIdle"));
    break;
  }
  case "rollback": {
    const res = engine(["rollback", arg || "previous"]);
    if (res.code !== 0) {
      console.error(res.data?.error || "rollback failed");
      code = 1;
    } else say("cli.learnInUse", res.data.active.generation || message("learn.shipped"));
    break;
  }
  case "history":
    code = history();
    break;
  case "dry-run": {
    const { data } = engine(["run", "--dry-run"]);
    if (!data) {
      code = 1;
      break;
    }
    if (!data.would_run) say("cli.learnWaiting", (data.conditions?.reasons || []).map(reason).join(", ") || data.pack?.error || data.sandbox?.error || "-");
    console.log(JSON.stringify({ backend: data.backend, preset: data.preset, estimates: data.estimates, sandbox: data.sandbox, pack: data.pack }, null, 2));
    break;
  }
  case "share":
    if (arg === "on" || arg === "off") code = await shareSet("share", arg === "on");
    else if (!arg || arg === "status") code = await shareStatus();
    else {
      say("cli.learnShareUsage");
      code = 2;
    }
    break;
  case "receive":
    if ((arg === "on" || arg === "off") && ["devices", "friends", "project"].includes(arg2)) code = await shareSet(arg2, arg === "on");
    else if (!arg || arg === "status") code = await shareStatus();
    else if (arg === "run") {
      const { data } = engine(["receive", "run", "--now"]);
      if (!data) code = 1;
      else if (data.status === "finished") console.log(message(data.outcome === "adopted" ? "learn.share.notice.received_adopted" : "learn.share.notice.received_rejected").replace("{name}", data.name || message("learn.share.unnamed")));
      else if (data.status === "nothing") say("cli.learnReceivedNone");
      else if (data.status === "busy") say("cli.learnBusy");
      else if (data.status === "waiting") say("cli.learnWaiting", data.reasons.map(reason).join(", "));
      else if (data.status === "error") {
        console.error(data.error);
        code = 1;
      } else say("cli.learnState", data.stopped_because || "");
    } else {
      say("cli.learnShareUsage");
      code = 2;
    }
    break;
  case "pair":
    code = await pair(arg);
    break;
  case "devices":
    code = await devices();
    break;
  case "contribute":
    code = contribute(arg, arg2);
    break;
  case "maintainer": {
    // keygen|pubkey|sign|verify for the project's maintainer key (docs/MAINTAINER-KEY.md). English only:
    // a tool for the maintainer, not for users.
    const res = spawnSync(process.execPath, [path.join(ROOT, "hive", "bin", "maintainer.mjs"), ...process.argv.slice(3)], { stdio: "inherit" });
    code = res.status ?? 1;
    break;
  }
  default:
    say("cli.learnUsage");
    say("cli.learnShareUsage");
    say("cli.contributeUsage");
    code = 2;
}
process.exit(code);
