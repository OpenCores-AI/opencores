import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { homeDir } from "./paths";

// "Update now" in the app runs the same routine as `opencores update` on the command line.
// The routine writes its progress to update-status.json in the data folder; the app reads it.

export type UpdateRun = {
  state: "idle" | "running" | "done" | "failed";
  step?: string;
  version?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
};

const statusFile = () => path.join(homeDir(), "update-status.json");

export function updateRun(): UpdateRun {
  try {
    const run = JSON.parse(fs.readFileSync(statusFile(), "utf8")) as UpdateRun;
    // A run that stopped reporting (the machine went down mid-update) is not "running" forever.
    if (run.state === "running" && Date.now() - (run.startedAt || 0) > 30 * 60_000) return { ...run, state: "failed", error: "The update did not finish." };
    return run;
  } catch {
    return { state: "idle" };
  }
}

/** Starts `opencores update` in the background. It outlives this server, which it restarts. */
export function startUpdate(): boolean {
  if (updateRun().state === "running") return false;
  fs.writeFileSync(statusFile(), JSON.stringify({ state: "running", step: "starting", startedAt: Date.now() }));
  // OPENCORES_UPDATE_CLI is for tests: a stand-in that reports the same progress.
  const cli = process.env.OPENCORES_UPDATE_CLI || path.join(/*turbopackIgnore: true*/ process.cwd(), "bin", "opencores");
  spawn(/*turbopackIgnore: true*/ cli, ["update", "--background"], { detached: true, stdio: "ignore", env: process.env }).unref();
  return true;
}
