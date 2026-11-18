#!/usr/bin/env node
// Model files and llama-server options, from lib/models.json (the one place that names the files).
//   node scripts/models.mjs choose [--ram N]          "<repo>\t<file>\t<label>" of the default for this computer
//   node scripts/models.mjs pick <file>               "<repo>\t<file>\t<label>" of a named file (OPENCORES_MODEL_FILE)
//   node scripts/models.mjs files                     every downloadable file, one per line: "<file>\t<sizeGb>\t<note>"
//   node scripts/models.mjs url <repo> <file>         the download URL
//   node scripts/models.mjs upgrade <modelPath>       "<repo>\t<file>" of the recommended file, or nothing
//   node scripts/models.mjs serve-args <llama-server> [--ram N]   extra llama-server options, one per line
//   node scripts/models.mjs ctx <contextSize> <mathsReasoning> [--ram N]   the context to start llama-server with
//   node scripts/models.mjs ram                       this computer's memory in GiB, as the installer counts it
// OPENCORES_RAM_GB overrides the measured memory (tests).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MODELS = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "models.json"), "utf8"));

/** Memory in whole GiB, as install.sh counts it: rounded down on macOS, to the nearest GiB on Linux. */
export function ramGib() {
  if (process.env.OPENCORES_RAM_GB) return Number(process.env.OPENCORES_RAM_GB);
  const gib = os.totalmem() / 1073741824;
  return process.platform === "darwin" ? Math.floor(gib) : Math.round(gib);
}

/** Core-1 with 16 GiB or more, Core-1 mini below. */
export function familyFor(ram) {
  const big = ram >= MODELS.smallMachine.belowGib;
  return MODELS.families.find((f) => f.ramClass === (big ? "large" : "small"));
}
export const familyOfFile = (file) => MODELS.families.find((f) => f.files.some((x) => x.file === file));
/** The Hugging Face user or organisation that holds the model repositories (OPENCORES_HF_NAMESPACE overrides it). */
export const namespace = () => process.env.OPENCORES_HF_NAMESPACE || MODELS.namespace;
/** "<namespace>/<repo>" of a family. */
export const repoOf = (fam) => `${namespace()}/${fam.repo}`;
export const urlFor = (repo, file) => `${MODELS.host}/${repo}/resolve/main/${file}`;

/** The recommended file when the current one is an earlier default (the old Q4_K_M), else null. */
export function upgradeFor(modelPath) {
  const file = path.basename(String(modelPath || ""));
  const fam = familyOfFile(file);
  const entry = fam?.files.find((x) => x.file === file);
  if (!fam || !entry?.previousDefault || file === fam.default) return null;
  return { repo: repoOf(fam), file: fam.default, url: urlFor(repoOf(fam), fam.default), from: file };
}

/**
 * Extra llama-server options by memory class. On machines below 16 GiB, the prompt cache that
 * llama-server keeps in RAM (default 8,192 MiB) and the context checkpoints (default 32 per slot,
 * about 50 MiB each for Core-1 mini) would grow during a session past the ~100 MiB of headroom
 * Core-1-mini-Q5_K_M has on an 8 GB machine. So:
 *   --cache-ram 412        the prompt cache is capped at 412 MiB (512 before the third checkpoint
 *                          was added, so the worst case stays 412 + 3 x 2 x 50 = 712 MiB as before);
 *   --parallel 2           two slots: a chat answer plus one other request (title, task) at a time;
 *   --kv-unified           with an explicit slot count llama-server would otherwise split the context
 *                          between slots; unified, each request can still use the whole -c 16384, and
 *                          the KV memory (512 MiB measured) is the same as with the default 4 slots;
 *   --ctx-checkpoints 3    at most 3 checkpoints per slot (50 MiB each: at most 300 MiB for the two
 *                          slots, instead of up to 32 each). Core-1 mini's linear-attention layers
 *                          cannot be rolled back, so a chat turn reuses the cached conversation only
 *                          from a checkpoint; llama-server makes one at the start of the last user
 *                          message and two near the end of the prompt, and with 2 the first was lost
 *                          whenever the new message carried long knowledge excerpts;
 *   --no-cache-idle-slots  keep a finished chat in its slot instead of moving it to the prompt cache
 *                          and clearing the slot when another request starts: a cache entry is
 *                          only reloaded when a quarter of it is still valid, which failed on the turn
 *                          after a message with long excerpts (docs/CHAT-PERFORMANCE.md).
 * The context size itself stays at contextSize from the config (16,384 by default), the value the
 * memory measurement used. Options this llama-server build does not list in --help are left out.
 * At 16 GiB and more the defaults of llama-server are kept.
 */
export function serveArgs(ram, help = "") {
  const s = MODELS.smallMachine;
  if (ram >= s.belowGib) return [];
  const want = [
    ["--cache-ram", String(s.cacheRamMib)],
    ["--parallel", String(s.parallel)],
    ["--kv-unified"],
    ["--ctx-checkpoints", String(s.ctxCheckpoints)],
    ...(s.keepIdleSlots ? [["--no-cache-idle-slots"]] : []),
  ];
  return want.filter(([flag]) => !help || help.includes(flag)).flat();
}

/**
 * The context size to start the model server with: the configured one, or at least mathsLong.context when the maths
 * reasoning setting is "long" on a machine with mathsLong.fullFromGib or more (docs/MATHS-REASONING.md).
 */
export function serveContext(base, maths, ram) {
  const L = MODELS.mathsLong;
  const ctx = Number(base) || 16384;
  return maths === "long" && ram >= L.fullFromGib ? Math.max(ctx, L.context) : ctx;
}

function llamaHelp(bin) {
  try {
    return execFileSync(bin, ["--help"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 });
  } catch (err) {
    return String(err?.stdout || "") + String(err?.stderr || "");
  }
}

const argValue = (args, name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const ram = argValue(args, "--ram") !== undefined ? Number(argValue(args, "--ram")) : ramGib();
  const line = (f, file) => console.log(`${repoOf(f)}\t${file}\t${f.label}`);
  if (cmd === "choose") {
    const f = familyFor(ram);
    line(f, f.default);
  } else if (cmd === "pick") {
    const f = familyOfFile(args[0]);
    const published = f?.files.find((x) => x.file === args[0] && !x.previousDefault);
    if (!published) {
      console.error(`Unknown model file: ${args[0]}. Known files:\n  ${MODELS.families.flatMap((x) => x.files.filter((y) => !y.previousDefault).map((y) => y.file)).join("\n  ")}`);
      process.exit(2);
    }
    line(f, args[0]);
  } else if (cmd === "files") {
    for (const f of MODELS.families) for (const x of f.files) if (!x.previousDefault) console.log(`${x.file}\t${x.sizeGb}\t${x.note}`);
  } else if (cmd === "url") {
    console.log(urlFor(args[0], args[1]));
  } else if (cmd === "upgrade") {
    const u = upgradeFor(args[0]);
    if (u) console.log(`${u.repo}\t${u.file}`);
  } else if (cmd === "serve-args") {
    for (const a of serveArgs(ram, args[0] && !args[0].startsWith("--") ? llamaHelp(args[0]) : "")) console.log(a);
  } else if (cmd === "ctx") {
    console.log(serveContext(args[0], args[1] && !args[1].startsWith("--") ? args[1] : "", ram));
  } else if (cmd === "ram") {
    console.log(ram);
  } else {
    console.error("Usage: node scripts/models.mjs choose|pick|files|url|upgrade|serve-args|ctx|ram");
    process.exit(2);
  }
}
