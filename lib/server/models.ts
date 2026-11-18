import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import models from "../models.json";
import { loadConfig } from "./config";

// The model file in use and, when it is an earlier default (the 4-bit Q4_K_M files), the
// recommended file to move to. The names come from lib/models.json, the one place that lists them.
// Nothing is downloaded here: the offer is shown in Settings, and `opencores model upgrade`
// downloads only when the user runs it.

type FileEntry = { file: string; sizeGb: number; residentMib: number; note: string; previousDefault?: boolean };
type Family = { id: string; label: string; repo: string; default: string; files: FileEntry[] };

export type ModelInfo = {
  file: string;
  family: string | null;
  recommended: boolean;
  upgrade: { file: string; sizeGb: number; url: string } | null;
};

/** The Hugging Face user or organisation that holds the model repositories (OPENCORES_HF_NAMESPACE overrides it). */
export function hfNamespace(): string {
  return process.env.OPENCORES_HF_NAMESPACE || models.namespace;
}

export function modelInfo(modelPath = loadConfig().modelPath): ModelInfo {
  const file = modelPath ? path.basename(modelPath) : "";
  const fam = (models.families as Family[]).find((f) => f.files.some((x) => x.file === file));
  const entry = fam?.files.find((x) => x.file === file);
  const target = fam?.files.find((x) => x.file === fam.default);
  const upgrade =
    fam && entry?.previousDefault && target && file !== fam.default
      ? { file: target.file, sizeGb: target.sizeGb, url: `${models.host}/${hfNamespace()}/${fam.repo}/resolve/main/${target.file}` }
      : null;
  return { file, family: fam?.label ?? null, recommended: !!fam && file === fam.default, upgrade };
}

/**
 * This computer's memory in whole GiB, as install.sh and scripts/models.mjs count it (rounded down on macOS, to the
 * nearest GiB on Linux). OPENCORES_RAM_GB overrides it; OPENCORES_RAM_GB_FILE (tests) names a file holding the value.
 */
export function machineRamGib(): number {
  const file = process.env.OPENCORES_RAM_GB_FILE;
  if (file) {
    try {
      const v = Number(fs.readFileSync(file, "utf8").trim());
      if (v > 0) return v;
    } catch {}
  }
  if (process.env.OPENCORES_RAM_GB) return Number(process.env.OPENCORES_RAM_GB);
  const gib = os.totalmem() / 1073741824;
  return process.platform === "darwin" ? Math.floor(gib) : Math.round(gib);
}

/** The context the model server is started with (same rule as scripts/models.mjs serveContext). */
export function serveContext(base: number, maths: string, ram = machineRamGib()): number {
  const L = models.mathsLong;
  const ctx = Number(base) || 16384;
  return maths === "long" && ram >= L.fullFromGib ? Math.max(ctx, L.context) : ctx;
}

/** Tokens kept free next to the thinking budget: landing (400) and the landing sentence and rounding (64). */
export const BUDGET_RESERVE = 464;

/**
 * What "long" means on this computer. full: the server gets a larger context (mathsLong.context) and the budget is
 * 16,384. Otherwise the context stays (no extra memory on a machine that has little to spare) and the budget is
 * capped to what fits next to the prompt; `budget` is then the figure for a short question (a 400-token prompt).
 */
export function mathsLongInfo(base = loadConfig().contextSize, ram = machineRamGib()) {
  const L = models.mathsLong;
  const full = ram >= L.fullFromGib;
  const context = full ? Math.max(base, L.context) : base;
  const budget = full ? L.budget : Math.min(L.budget, Math.floor((base - BUDGET_RESERVE - 400) / 500) * 500);
  return { full, ram, context, budget, fullFromGib: L.fullFromGib };
}

/**
 * Restarts the model server so that it uses the context the configuration now asks for (`opencores model reload`).
 * Runs in the background; OPENCORES_MODEL_CLI (tests) replaces bin/opencores.
 */
export function reloadModelServer(): void {
  const cli = process.env.OPENCORES_MODEL_CLI || path.join(/*turbopackIgnore: true*/ process.cwd(), "bin", "opencores");
  spawn(/*turbopackIgnore: true*/ cli, ["model", "reload"], { detached: true, stdio: "ignore", env: process.env }).unref();
}
