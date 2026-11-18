// Checks the real `opencores update` routine of bin/opencores, end to end, in a sandbox:
// a temporary "origin" repository with a release tag, an installed copy cloned from it, a
// stand-in hive daemon that serves the release manifest (GET /update), and a stand-in app
// (`npm run start`). Nothing outside the temporary folder is touched, nothing is downloaded.
//   npm run test:update
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const T = fs.mkdtempSync(path.join(os.tmpdir(), "opencores-update-test-"));
const origin = path.join(T, "origin");
const repo = path.join(T, "repo");
const home = path.join(T, "home");

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

const appPort = await freePort();
const hivePort = await freePort();
const env = { ...process.env, OPENCORES_HOME: home, OPENCORES_PORT: String(appPort), OPENCORES_LANG: "en" };
const cli = (...args) => spawnSync(path.join(repo, "bin", "opencores"), args, { env, encoding: "utf8", timeout: 120_000 });

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`ok    ${name}`);
  } catch (err) {
    results.push(false);
    console.log(`FAIL  ${name}\n      ${String(err?.message || err).split("\n").join("\n      ")}`);
  }
}

// --- The origin repository: the real CLI and its helpers, a stand-in app and daemon. ---
for (const f of ["bin/opencores", "scripts/config.mjs", "scripts/msg.mjs", "scripts/lowpower.mjs", "lib/i18n/languages.ts", "lib/i18n/locales/en.json"]) {
  write(path.join(origin, f), fs.readFileSync(path.join(ROOT, f), "utf8"));
}
fs.chmodSync(path.join(origin, "bin", "opencores"), 0o755);
const pkg = (version) =>
  JSON.stringify({ name: "opencores-sandbox", version, private: true, scripts: { build: `node -e "require('fs').writeFileSync('build.txt','${version}')"`, start: "node server.js" } });
const lock = (name, version) => JSON.stringify({ name, version, lockfileVersion: 3, requires: true, packages: { "": { name, version } } });
write(path.join(origin, "package.json"), pkg("0.1.0"));
write(path.join(origin, "package-lock.json"), lock("opencores-sandbox", "0.1.0"));
write(
  path.join(origin, "server.js"),
  `require("http").createServer((q, s) => s.end(JSON.stringify({ version: require("./package.json").version }))).listen(Number(process.env.OPENCORES_PORT), "127.0.0.1");\n`
);
write(path.join(origin, "hive", "package.json"), JSON.stringify({ name: "hive-sandbox", version: "0.1.0", private: true }));
write(path.join(origin, "hive", "package-lock.json"), lock("hive-sandbox", "0.1.0"));
// The stand-in daemon: /status, and /update from $OPENCORES_HOME/manifest.json.
write(
  path.join(origin, "hive", "src", "daemon.mjs"),
  `import fs from "node:fs"; import http from "node:http"; import path from "node:path";
const home = process.env.OPENCORES_HOME;
const port = JSON.parse(fs.readFileSync(path.join(home, "config.json"), "utf8")).hive.controlPort;
http.createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/update") return res.end(fs.readFileSync(path.join(home, "manifest.json")));
  res.end(JSON.stringify({ enabled: true, peers: 0 }));
}).listen(port, "127.0.0.1", () => fs.writeFileSync(path.join(home, "hive.pid"), String(process.pid)));
process.on("SIGTERM", () => { fs.rmSync(path.join(home, "hive.pid"), { force: true }); process.exit(0); });
`
);
git(origin, "init", "-q", "-b", "main");
git(origin, "add", "-A");
git(origin, "commit", "-qm", "0.1.0");
git(origin, "tag", "v0.1.0");
write(path.join(origin, "package.json"), pkg("0.2.0"));
write(path.join(origin, "package-lock.json"), lock("opencores-sandbox", "0.2.0"));
git(origin, "commit", "-qam", "0.2.0");
git(origin, "tag", "v0.2.0");
const signed = git(origin, "rev-parse", "v0.2.0^{commit}");
git(origin, "commit", "-q", "--allow-empty", "-m", "after the release");
const other = git(origin, "rev-parse", "HEAD");

// --- The installed copy, at 0.1.0. ---
git(T, "clone", "-q", origin, repo);
git(repo, "checkout", "-q", "--detach", "v0.1.0");
fs.mkdirSync(path.join(repo, "hive", "node_modules"), { recursive: true });
fs.mkdirSync(path.join(repo, ".next"));
fs.mkdirSync(home);
fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ apiKey: "oc-x", hive: { enabled: true, controlPort: hivePort }, telemetry: { enabled: false } }));
const manifest = (commit, signedFlag = true) =>
  fs.writeFileSync(
    path.join(home, "manifest.json"),
    JSON.stringify({ current: "0.1.0", latest: "0.2.0", updateAvailable: true, signed: signedFlag, manifest: { kind: "release", version: "0.2.0", tag: "v0.2.0", commit, repo: origin } })
  );
const status = () => JSON.parse(fs.readFileSync(path.join(home, "update-status.json"), "utf8"));
const head = () => git(repo, "rev-parse", "HEAD");
const appVersion = async () => (await (await fetch(`http://127.0.0.1:${appPort}/`)).json()).version;

try {
  await test("start: the stand-in app and daemon run through the real CLI", async () => {
    manifest(signed, false);
    const r = cli("start");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /App running at/);
    assert.equal(await appVersion(), "0.1.0");
  });

  await test("an unsigned release is not installed", async () => {
    const r = cli("update");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /No newer signed release/);
    assert.equal(head(), git(repo, "rev-parse", "v0.1.0^{commit}"));
  });

  await test("a signed manifest whose commit is not the tag's commit is refused", async () => {
    manifest(other);
    const r = cli("update");
    assert.equal(r.status, 1);
    assert.match(r.stderr, /does not match the signed release/);
    assert.equal(status().state, "failed");
    assert.equal(head(), git(repo, "rev-parse", "v0.1.0^{commit}"), "nothing was changed");
  });

  await test("a signed release: fetch the tag, verify the commit, reinstall, restart, report progress", async () => {
    manifest(signed);
    const r = cli("update");
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Updated to 0\.2\.0/);
    assert.equal(head(), signed);
    assert.equal(fs.readFileSync(path.join(repo, "build.txt"), "utf8"), "0.2.0", "the app was rebuilt");
    const s = status();
    assert.deepEqual([s.state, s.version], ["done", "0.2.0"]);
    assert.equal(await appVersion(), "0.2.0", "the restarted app is the new version");
  });

  await test("--background returns at once and the detached routine finishes on its own", async () => {
    git(repo, "checkout", "-q", "--detach", "v0.1.0");
    const t0 = Date.now();
    const r = cli("update", "--background");
    assert.equal(r.status, 0);
    assert.ok(Date.now() - t0 < 5000, "returned at once");
    let s;
    for (let i = 0; i < 200; i++) {
      await new Promise((ok) => setTimeout(ok, 200));
      s = status();
      if (s.state === "done" || s.state === "failed") break;
    }
    assert.equal(s.state, "done", JSON.stringify(s));
    assert.equal(head(), signed);
  });
} finally {
  const r = cli("stop");
  if (r.status !== 0) console.log(r.stdout, r.stderr);
  fs.rmSync(T, { recursive: true, force: true });
}

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed} of ${results.length} update checks passed.`);
process.exit(failed ? 1 : 0);
