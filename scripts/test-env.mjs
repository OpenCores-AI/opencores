// Shared setup for `npm run test:api` and `npm run test:ui`: a temporary OPENCORES_HOME,
// the mock model, the mock hive, a stand-in for the pmtiles tool, and the built app
// (`npm run build` first). Nothing here touches ~/.opencores.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.TEST_PORT || 18790);
export const APP = `http://127.0.0.1:${PORT}`;
export const MODEL = `http://127.0.0.1:${PORT + 1}`;
export const HIVE = `http://127.0.0.1:${PORT + 2}`;
export const DEAD_PLANET = "http://127.0.0.1:9/planet.pmtiles";

// Stand-in for `pmtiles extract`, driven by the first number of --bbox:
//   100 -> fails, 50 -> slow (for cancel), -170 -> dry run reports 3.0 GB, -160 -> 50 GB.
// The output file is a copy of $OPENCORES_TEST_PMTILES when that is set (a real extract, so
// the UI test can render it), otherwise 300 kB of filler.
const FAKE_PMTILES = `#!/bin/sh
out="$3"; bbox=""; dry=0
for a in "$@"; do
  case "$a" in --bbox=*) bbox="\${a#--bbox=}" ;; --dry-run) dry=1 ;; esac
done
first="\${bbox%%,*}"
echo "$(date) extract.go:401: fetching 3 dirs, 3 chunks, 3 requests" >&2
if [ "$dry" = 1 ]; then
  size="1.4 MB"
  [ "$first" = "-170" ] && size="3.0 GB"
  [ "$first" = "-160" ] && size="50 GB"
  echo "extract.go:612: Extract transferred $size (overfetch 0.05) for an archive size of $size" >&2
  exit 0
fi
if [ "$first" = "100" ]; then echo "extract.go: fatal: simulated network failure" >&2; exit 1; fi
steps=4; pause=0.15
[ "$first" = "50" ] && steps=40 && pause=0.25
i=0
while [ "$i" -lt "$steps" ]; do
  i=$((i + 1))
  printf '\\rfetching chunks  %s%% |####      | (620 kB/1.3 MB, 311 kB/s) [1s:2s]' "$((i * 100 / steps))" >&2
  sleep "$pause"
done
if [ -n "$OPENCORES_TEST_PMTILES" ] && [ -f "$OPENCORES_TEST_PMTILES" ]; then cp "$OPENCORES_TEST_PMTILES" "$out"; else head -c 300000 /dev/urandom > "$out"; fi
echo "extract.go:606: Completed" >&2
`;

// Stand-in for `opencores update --background`: reports the same steps as the real routine
// (bin/opencores) in update-status.json, without touching git or npm. The real routine is
// checked on its own by scripts/test-update.sh.
const FAKE_UPDATE = `#!/bin/sh
f="$OPENCORES_HOME/update-status.json"
(
  for step in fetching verifying installing restarting; do
    printf '{"state":"running","step":"%s","version":"0.2.0","startedAt":%s000}' "$step" "$(date +%s)" > "$f"
    sleep 0.4
  done
  printf '{"state":"done","version":"0.2.0","startedAt":%s000,"finishedAt":%s000}' "$(date +%s)" "$(date +%s)" > "$f"
) >/dev/null 2>&1 &
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(url, what) {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(1000) });
      return;
    } catch {
      await sleep(150);
    }
  }
  throw new Error(`${what} did not start at ${url}`);
}

// Learning in mock mode: the placeholder pack (learn/pack/placeholder) and an engine that fakes the
// model and the training, so a whole round runs in seconds. The mock candidate is clearly better at
// coding, so "Learn now" ends with a kept version. Learning itself starts off.
export const LEARN_SETTINGS = {
  enabled: false,
  max_minutes_per_day: 600,
  max_load_per_cpu: 1e9,
  idle_minutes: 1,
  practice: { tasks_per_generation: 3, n_solve: 5, n_verify: 2, max_user_seeds: 2 },
  train: { backend: "mock", min_examples: 1 },
  sandbox: { min_level: "hook" },
  mock: {
    base_skills: { coding: 0.5, math: 0.5, instruction: 0.5, test_writing: 0.5 },
    candidate_skills: { coding: 0.97, math: 0.5, instruction: 0.5, test_writing: 0.5 },
    solve_skill: 0.95,
    healthy: true,
  },
};
export function setupLearning(home) {
  const res = spawnSync(process.env.OPENCORES_PYTHON || "python3", ["-m", "learn", "--json", "pack", "install", path.join("learn", "pack", "placeholder")], {
    cwd: ROOT,
    env: { ...process.env, OPENCORES_HOME: home },
    encoding: "utf8",
  });
  if (res.status !== 0) throw new Error(`could not install the placeholder learning pack: ${res.stderr || res.stdout}`);
  fs.writeFileSync(path.join(home, "learn", "settings.json"), JSON.stringify(LEARN_SETTINGS));
}

/** Removes a test home, including the read-only learning pack. */
function removeHome(home) {
  try {
    execChmod(home);
  } catch {}
  fs.rmSync(home, { recursive: true, force: true });
}
function execChmod(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      fs.chmodSync(p, 0o700);
      execChmod(p);
    }
  }
}

export async function startEnv({ beforeStart } = {}) {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) throw new Error("Run `npm run build` first.");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "opencores-test-"));
  fs.mkdirSync(path.join(home, "bin"));
  fs.writeFileSync(path.join(home, "bin", "pmtiles"), FAKE_PMTILES, { mode: 0o755 });
  fs.writeFileSync(path.join(home, "bin", "fake-update"), FAKE_UPDATE, { mode: 0o755 });
  // Stand-in for `opencores model reload` (the maths "long" setting restarts the model server): records the call.
  fs.writeFileSync(path.join(home, "bin", "fake-model"), `#!/bin/sh\necho "$@" >> "$OPENCORES_HOME/model-cli.log"\n`, { mode: 0o755 });
  // The memory class the app sees (tests change it): 8 GiB unless a test writes another value.
  fs.writeFileSync(path.join(home, "ram-gb"), "8");
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      modelBaseUrl: `${MODEL}/v1`,
      apiKey: "oc-test-key",
      hive: { enabled: true, askWhenStuck: true, controlPort: PORT + 2, bootstrap: [] },
      // A planet URL nothing listens on: the tests never reach the real map server, and the
      // Map page behaves as it does without a connection.
      maps: { planetUrl: DEAD_PLANET, maxAreaGb: 10 },
      // The first-start learning question is answered; one UI test asks it again on purpose.
      learn: { asked: true },
    })
  );
  setupLearning(home);
  // The first-start contribution question is answered (no); one UI test asks it again on purpose.
  fs.mkdirSync(path.join(home, "contribute"), { mode: 0o700 });
  fs.writeFileSync(path.join(home, "contribute", "settings.json"), JSON.stringify({ asked: true, on: false, tier2: false }));
  if (beforeStart) await beforeStart(home);

  const env = {
    ...process.env,
    // Stand-ins on the mock model server for Nominatim and DuckDuckGo; the update routine.
    OPENCORES_NOMINATIM_URL: MODEL,
    OPENCORES_SEARCH_URL: `${MODEL}/html/`,
    OPENCORES_UPDATE_CLI: path.join(home, "bin", "fake-update"),
    OPENCORES_MODEL_CLI: path.join(home, "bin", "fake-model"),
    OPENCORES_RAM_GB_FILE: path.join(home, "ram-gb"),
    // The automatic first-start lookup is started by the tests themselves.
    OPENCORES_SKIP_LOCAL_LOOKUP: "1",
    // Learning: on mains power and idle, whatever this machine is doing.
    OPENCORES_LEARN_BATTERY: "100,ac",
    OPENCORES_LEARN_IDLE_SECONDS: "999999",
    OPENCORES_HOME: home, MOCK_PORT: String(PORT + 1), MOCK_HIVE_PORT: String(PORT + 2) };
  const procs = {};
  const logs = { app: "" };
  const run = (name, args, extra = {}) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"], detached: true });
    const keep = (d) => name === "app" && (logs.app += d);
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    procs[name] = child;
  };
  const kill = async (name) => {
    const child = procs[name];
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((r) => child.once("exit", r));
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
    await Promise.race([gone, sleep(3000)]);
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
    delete procs[name];
  };
  /** extra: environment variables for this start only (for example to allow the first-start lookup). */
  const startApp = async (extra = {}) => {
    run("app", [path.join("node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(PORT)], extra);
    await waitFor(`${APP}/api/lock`, "The app");
  };
  const startHive = async () => {
    run("hive", ["scripts/mock-hive.mjs"]);
    await waitFor(`${HIVE}/status`, "The mock hive");
  };

  run("model", ["scripts/mock-model.mjs"]);
  await waitFor(`${MODEL}/v1/models`, "The mock model");
  await startHive();
  await startApp();

  return {
    home,
    logs,
    startHive,
    stopHive: () => kill("hive"),
    stopApp: () => kill("app"),
    startApp,
    async stop() {
      for (const name of Object.keys(procs)) await kill(name);
      removeHome(home);
    },
  };
}
