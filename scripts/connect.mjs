#!/usr/bin/env node
// `opencores connect`: sets up coding tools to use the local model through the app's
// OpenAI-compatible endpoint (http://127.0.0.1:8790/api/v1, the API key in config.json).
//   connect.mjs                        lists the supported tools
//   connect.mjs opencode [--default]   merges the OpenCores provider into opencode's global config
//   connect.mjs show <tool>            only prints the settings (opencode, aider, openai)
//
// opencode reads ~/.config/opencode/opencode.json or opencode.jsonc ($XDG_CONFIG_HOME is
// honoured). The file is parsed, the provider block merged in, and the result written back;
// every other setting is kept, the first change leaves a .bak copy, and a file that cannot be
// parsed is left alone. The block uses the V1 shape ("provider", "npm", "options"), which both
// opencode 1.x and 2.x read (https://opencode.ai/docs/migrate-v1); a file that already uses the
// V2 "providers" map gets the V2 shape there instead.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { message } from "./msg.mjs";

const PROVIDER = "opencores";
const say = (key, ...values) => console.log(message(key, ...values));
const fail = (key, ...values) => {
  console.error(message(key, ...values));
  process.exit(1);
};

function settings() {
  const home = process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
  let cfg = {};
  try {
    cfg = JSON.parse(fs.readFileSync(path.join(home, "config.json"), "utf8"));
  } catch {}
  const name = typeof cfg.modelName === "string" && cfg.modelName ? cfg.modelName : "core";
  const context = Number(cfg.contextSize) > 0 ? Number(cfg.contextSize) : 16384;
  return {
    baseURL: `http://127.0.0.1:${process.env.OPENCORES_PORT || 8790}/api/v1`,
    apiKey: String(cfg.apiKey || ""),
    name,
    think: `${name}-think`,
    context,
    // Leave most of a small window for the prompt; opencode reserves the output part.
    output: Math.min(8192, Math.floor(context / 4)),
  };
}

// ---- opencode ---------------------------------------------------------------

function opencodeFile() {
  const dir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "opencode");
  const jsonc = path.join(dir, "opencode.jsonc");
  return fs.existsSync(jsonc) ? jsonc : path.join(dir, "opencode.json");
}

/** JSON with comments and trailing commas (the JSONC that opencode accepts) -> plain JSON text. */
export function stripJsonc(text) {
  let out = "";
  let comments = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "/") {
      comments = true;
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      comments = true;
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 1;
    } else if (c === ",") {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] !== "}" && text[j] !== "]") out += c;
    } else {
      out += c;
    }
  }
  return { json: out, comments };
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The provider block, in the V1 shape or the V2 shape. */
function opencodeBlock(s, v2) {
  const limit = { context: s.context, output: s.output };
  const model = (label) =>
    v2 ? { name: label, capabilities: { tools: true }, limit } : { name: label, tool_call: true, limit };
  const models = { [s.name]: model("Core (thinking off)"), [s.think]: model("Core (thinking on)") };
  return v2
    ? { name: "OpenCores (local)", package: "@opencode/ai/providers/openai-compatible", settings: { baseURL: s.baseURL, apiKey: s.apiKey }, models }
    : { name: "OpenCores (local)", npm: "@ai-sdk/openai-compatible", options: { baseURL: s.baseURL, apiKey: s.apiKey }, models };
}

/** Merges our block into an existing one: our fields win, anything else the user added stays. */
function mergeBlock(old, ours) {
  if (!isObject(old)) return ours;
  const out = { ...old, ...ours };
  for (const key of ["options", "settings"]) if (ours[key]) out[key] = { ...(isObject(old[key]) ? old[key] : {}), ...ours[key] };
  out.models = { ...(isObject(old.models) ? old.models : {}) };
  for (const [id, model] of Object.entries(ours.models)) out.models[id] = { ...(isObject(out.models[id]) ? out.models[id] : {}), ...model };
  return out;
}

/** Returns the merged config, or throws when the existing one has a shape we must not touch. */
export function mergeOpencode(config, s, { setDefault = false } = {}) {
  const next = { $schema: "https://opencode.ai/config.json", ...config };
  const v2 = isObject(next.providers) && !next.provider;
  const key = v2 ? "providers" : "provider";
  const other = v2 ? "provider" : "providers";
  if (next[key] !== undefined && !isObject(next[key])) throw new Error(`"${key}" is not an object`);
  next[key] = { ...(next[key] || {}) };
  next[key][PROVIDER] = mergeBlock(next[key][PROVIDER], opencodeBlock(s, v2));
  // An older block in the other map would shadow or duplicate this one.
  if (isObject(next[other]) && PROVIDER in next[other]) {
    next[other] = { ...next[other] };
    delete next[other][PROVIDER];
  }
  if (setDefault) next.model = `${PROVIDER}/${s.name}`;
  return next;
}

async function appAnswers(s) {
  try {
    const res = await fetch(`${s.baseURL}/models`, { headers: { authorization: `Bearer ${s.apiKey}` }, signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function connectOpencode(args) {
  const s = settings();
  const file = opencodeFile();
  let text = "";
  let config = {};
  let comments = false;
  const exists = fs.existsSync(file);
  if (exists) {
    text = fs.readFileSync(file, "utf8");
    if (text.trim()) {
      const stripped = stripJsonc(text);
      comments = stripped.comments;
      try {
        config = JSON.parse(stripped.json);
      } catch {
        fail("cli.connectInvalid", file);
      }
      if (!isObject(config)) fail("cli.connectInvalid", file);
    }
  }
  let next;
  try {
    next = mergeOpencode(config, s, { setDefault: args.includes("--default") });
  } catch {
    fail("cli.connectInvalid", file);
  }
  const out = JSON.stringify(next, null, 2) + "\n";
  if (exists && text.trim() && JSON.stringify(next) === JSON.stringify(config)) {
    say("cli.connectUnchanged", file);
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const backup = file + ".bak";
    let backedUp = false;
    if (exists && !fs.existsSync(backup)) {
      fs.copyFileSync(file, backup);
      backedUp = true;
    }
    // The file now holds the API key: keep it private to the user.
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, out, { mode: 0o600 });
    fs.renameSync(tmp, file);
    say(exists && config[next.providers ? "providers" : "provider"]?.[PROVIDER] ? "cli.connectUpdated" : "cli.connectAdded", file);
    if (backedUp) say("cli.connectBackup", backup);
    if (comments) say("cli.connectComments");
  }
  say("cli.connectModels", `${PROVIDER}/${s.name}`, `${PROVIDER}/${s.think}`);
  if (args.includes("--default")) say("cli.connectDefault", `${PROVIDER}/${s.name}`);
  say("cli.connectContext", String(s.context));
  say("cli.connectOpencodeNote");
  say("cli.connectKeyNote");
  console.log("");
  say("cli.connectStart", `${PROVIDER}/${s.name}`, `${PROVIDER}/${s.name}`);
  if (!(await appAnswers(s))) say("cli.connectNotRunning", s.baseURL);
}

// ---- show -------------------------------------------------------------------

function show(tool) {
  const s = settings();
  if (tool === "opencode") {
    say("cli.connectSnippetFile", opencodeFile());
    console.log(JSON.stringify({ $schema: "https://opencode.ai/config.json", provider: { [PROVIDER]: opencodeBlock(s, false) } }, null, 2));
    return;
  }
  if (tool === "aider") {
    say("cli.connectEnv");
    console.log(`  export OPENAI_API_BASE=${s.baseURL}\n  export OPENAI_API_KEY=${s.apiKey}\n`);
    say("cli.connectRun");
    console.log(`  aider --model openai/${s.name}\n`);
    say("cli.connectAiderMeta");
    const meta = { max_tokens: s.output, max_input_tokens: s.context, max_output_tokens: s.output, litellm_provider: "openai", mode: "chat" };
    console.log(JSON.stringify({ [`openai/${s.name}`]: meta, [`openai/${s.think}`]: meta }, null, 2));
    return;
  }
  if (tool === "openai") {
    say("cli.connectBaseUrl", s.baseURL);
    say("cli.connectApiKey", s.apiKey);
    say("cli.connectModelIds", s.name, s.think);
    say("cli.connectContext", String(s.context));
    return;
  }
  say("cli.connectUnknown", tool || "-");
  list();
  process.exit(2);
}

function list() {
  say("cli.connectList");
  for (const [tool, key] of [["opencode", "cli.connectToolOpencode"], ["aider", "cli.connectToolAider"], ["openai", "cli.connectToolOpenai"]])
    console.log(`  ${tool.padEnd(10)} ${message(key)}`);
  console.log("");
  say("cli.connectUsage");
}

const [cmd, ...args] = process.argv.slice(2);
const realpath = (file) => {
  try {
    return fs.realpathSync(file);
  } catch {
    return file;
  }
};
if (process.argv[1] && realpath(process.argv[1]) === realpath(fileURLToPath(import.meta.url))) {
  if (!cmd || cmd === "list" || cmd === "help") list();
  else if (cmd === "show") show(args[0]);
  else if (cmd === "opencode") await connectOpencode(args);
  else if (cmd === "aider" || cmd === "openai") {
    say("cli.connectShowOnly", cmd);
    console.log("");
    show(cmd);
  } else {
    say("cli.connectUnknown", cmd);
    list();
    process.exit(2);
  }
}
