import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const OUTPUT_LIMIT = 8000;

export type PythonResult = { output: string; exitCode: number | null; timedOut: boolean };

let unshareOk: boolean | undefined;

/** On Linux, `unshare -rn` runs the code in a user namespace without network. Not available on macOS. */
function canUnshare(): boolean {
  if (unshareOk === undefined) {
    unshareOk =
      process.platform === "linux" && spawnSync("unshare", ["-rn", "true"], { stdio: "ignore", timeout: 5000 }).status === 0;
  }
  return unshareOk;
}

/** Runs the code with `python3 -I` in a temporary folder. It is killed after timeoutSec, or when the signal aborts. */
export function runPython(code: string, signal?: AbortSignal, timeoutSec = 120): Promise<PythonResult> {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencores-py-"));
    const script = path.join(dir, "main.py");
    fs.writeFileSync(script, code);

    const python = ["python3", "-I", script];
    const [cmd, ...args] = canUnshare() ? ["unshare", "-rn", ...python] : python;
    let output = "";
    let truncated = false;
    let timedOut = false;
    let settled = false;

    const finish = (exitCode: number | null, extra = "") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", kill);
      fs.rmSync(dir, { recursive: true, force: true });
      const parts = [output.trimEnd()];
      if (truncated) parts.push("[output truncated]");
      if (timedOut) parts.push(`[stopped after ${timeoutSec} seconds]`);
      if (extra) parts.push(extra);
      resolve({ output: parts.filter(Boolean).join("\n") || "(no output)", exitCode, timedOut });
    };

    const child = spawn(cmd, args, {
      cwd: dir,
      // Minimal environment: nothing from the server's environment reaches the script.
      env: { PATH: process.env.PATH || "/usr/bin:/bin", HOME: dir, TMPDIR: dir, LANG: "C.UTF-8" } as unknown as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    const kill = () => {
      try {
        // Negative pid: the whole process group, including children the script started.
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeoutSec * 1000);
    signal?.addEventListener("abort", kill);

    const collect = (chunk: Buffer) => {
      if (output.length >= OUTPUT_LIMIT) {
        truncated = true;
        return;
      }
      output += chunk.toString("utf8");
      if (output.length > OUTPUT_LIMIT) {
        output = output.slice(0, OUTPUT_LIMIT);
        truncated = true;
      }
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (err) => finish(null, `Could not start python3: ${err.message}`));
    child.on("close", (exitCode) => finish(exitCode));
  });
}
