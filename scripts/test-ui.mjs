// Drives the real UI in headless Chrome (puppeteer-core with the system browser) against
// the built app and the mocks.   npm run build && npm run test:ui
//   CHROME_PATH=/path/to/chrome        browser to use (defaults to the usual install paths)
//   OPENCORES_TEST_PMTILES=file        a real .pmtiles extract, to render it on the Map page
//   UI_SHOTS=dir                       also save screenshots there
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { APP, HIVE, ROOT, startEnv } from "./test-env.mjs";

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && fs.existsSync(p));
if (!CHROME) {
  console.log("No Chrome or Chromium found. Set CHROME_PATH to run the UI test.");
  process.exit(2);
}
const SHOTS = process.env.UI_SHOTS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = await startEnv();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-first-run", "--window-size=1280,860"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 860 });
page.setDefaultTimeout(15_000);
const requests = [];
const consoleErrors = [];
page.on("request", (r) => requests.push(r.url()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("dialog", (d) => d.accept());

/** The first element matching the selector whose text or aria-label is exactly `text`. */
async function find(selector, text) {
  const handle = await page.waitForFunction(
    (selector, text) =>
      [...document.querySelectorAll(selector)].find((el) => (el.textContent || "").trim() === text || el.getAttribute("aria-label") === text || el.getAttribute("title") === text) || false,
    {},
    selector,
    text
  );
  return handle.asElement();
}
const click = async (selector, text) => (await find(selector, text)).click();
const until = (fn, ...args) => page.waitForFunction(fn, {}, ...args);
const hasText = (text) => until((t) => document.body.innerText.includes(t), text);
const go = (url) => page.goto(APP + url, { waitUntil: "networkidle2" });
const shot = async (name) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), page.screenshot({ path: path.join(SHOTS, `${name}.png`) }));
async function sendMessage(text) {
  await page.type('textarea[aria-label="Message"]', text);
  await page.keyboard.press("Enter");
}
const state = () => page.evaluate(() => fetch("/api/state").then((r) => r.json()));

const results = [];
async function test(name, fn) {
  // UI_ONLY=<regex> runs only the matching checks (the first-run check is needed by the others).
  if (process.env.UI_ONLY && !new RegExp(process.env.UI_ONLY).test(name) && !name.startsWith("first run")) return;
  try {
    await fn();
    results.push([name, true]);
    console.log(`ok    ${name}`);
  } catch (err) {
    results.push([name, false]);
    const where = String(err?.stack || "").split("\n").filter((l) => l.includes("test-ui.mjs")).map((l) => l.trim()).join("\n      ");
    console.log(`FAIL  ${name}\n      ${String(err?.message || err).split("\n")[0]}\n      ${where.trim()}`);
    await shot("fail-" + name.replace(/\W+/g, "-").slice(0, 40)).catch(() => {});
  }
}

try {
  await test("first run: a blocking dialog with the Terms, Usage Policy and disclaimer; tick and continue", async () => {
    await go("/");
    await page.waitForSelector("[data-disclaimer-dialog]");
    assert.match(await page.$eval("[data-disclaimer-short]", (el) => el.innerText), /experimental software.*no warranty/);
    assert.match(await page.$eval("[data-disclaimer-dialog]", (el) => el.innerText), /You alone are responsible/);
    assert.equal(await page.$eval("[data-disclaimer-continue]", (el) => el.disabled), true, "Continue is disabled until ticked");
    assert.match(await page.$eval("[data-disclaimer-tick]", (el) => el.parentElement.innerText), /I have read and accept the Terms of Use and the Usage Policy, and I understand the disclaimer/);
    // It cannot be dismissed: Escape and a click outside leave it open.
    await page.keyboard.press("Escape");
    await page.mouse.click(10, 10);
    await sleep(300);
    assert.ok(await page.$("[data-disclaimer-dialog]"), "still open");
    // The chat behind it is refused by the server too.
    const chat = await page.evaluate(() => fetch("/api/chats", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => r.json()));
    const refused = await page.evaluate((id) => fetch(`/api/chats/${id}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: "x" }) }).then((r) => r.status), chat.id);
    assert.equal(refused, 403);
    await page.evaluate((id) => fetch(`/api/chats/${id}`, { method: "DELETE" }), chat.id);
    for (const [doc, label, text] of [["terms", "Read the Terms of Use", /Limitation of liability/], ["usagePolicy", "Read the Usage Policy", /Sexualise minors/], ["disclaimer", "Read the full disclaimer", /No liability/]]) {
      await click(`[data-legal-toggle="${doc}"]`, label);
      await page.waitForSelector(`[data-legal-full="${doc}"]`);
      assert.match(await page.$eval(`[data-legal-full="${doc}"]`, (el) => el.innerText), text, doc);
    }
    await shot("first-run");
    await page.click("[data-disclaimer-tick]");
    await page.click("[data-disclaimer-continue]");
    await until(() => !document.querySelector("[data-disclaimer-dialog]"));
    const d = await page.evaluate(() => fetch("/api/legal").then((r) => r.json()));
    assert.equal(d.accepted, true);
    assert.deepEqual(d.acceptedVersions, d.versions, "the three versions are stored");
    await go("/");
    await sleep(300);
    assert.equal(await page.$("[data-disclaimer-dialog]"), null, "not shown again once accepted");
    // Settings > About shows the three texts and what was accepted.
    await go("/settings");
    await page.waitForSelector('[data-section="about"] [data-disclaimer-about]');
    assert.match(await page.$eval("[data-disclaimer-about]", (el) => el.innerText), /You accepted these on .*Terms of Use \d{4}-\d{2}-\d{2}, Usage Policy \d{4}-\d{2}-\d{2}, Disclaimer \d{4}-\d{2}-\d{2}/);
    for (const [doc, text] of [["terms", /Who these terms are between/], ["usagePolicy", /Attack computer systems/], ["disclaimer", /Use at your own risk/]]) {
      await page.click(`[data-about-doc="${doc}"]`);
      await until((doc, src) => new RegExp(src).test(document.querySelector(`[data-about-text="${doc}"]`)?.innerText || ""), doc, text.source);
    }
  });

  await test("new chat: type, send, streamed answer, chat listed in the sidebar", async () => {
    await go("/");
    await sendMessage("hello from the browser");
    await until(() => location.pathname.startsWith("/chat/"));
    await hasText("This is a mock reply to: hello from the browser");
    await until(() => !!document.querySelector('aside [data-chat-row="Mock Chat Title"]'));
    assert.ok(await page.$('[data-role="assistant"] .codeblock'), "code block rendered");
    await shot("chat-light");
  });

  await test("projects: create one, then move the chat into it from the row menu", async () => {
    await go("/projects");
    await click("button", "New project");
    await page.waitForSelector('[data-slot="dialog-content"] input');
    await page.type('[data-slot="dialog-content"] input', "Field notes");
    await click('[data-slot="dialog-content"] button', "Create");
    await until(() => !!document.querySelector('[data-project="Field notes"]'));
    await page.hover('aside [data-chat-row="Mock Chat Title"]');
    await click("aside button", "Options for Mock Chat Title");
    await click('[data-slot="dropdown-menu-sub-trigger"]', "Move to");
    await click('[data-slot="dropdown-menu-item"]', "Field notes");
    await until(async () => {
      const s = await fetch("/api/state").then((r) => r.json());
      return s.chats[0].project_id === s.projects[0].id;
    });
    await click("button", "Pin Field notes");
    await until(() => [...document.querySelectorAll("aside a")].some((a) => a.textContent.trim() === "Field notes"));
  });

  await test("project page shows the moved chat; pinning the chat lists it under Pinned", async () => {
    const s = await state();
    await go(`/projects/${s.projects[0].id}`);
    await until(() => !!document.querySelector('main [data-chat-row="Mock Chat Title"]'));
    await click("main button", "Options for Mock Chat Title");
    await click('[data-slot="dropdown-menu-item"]', "Pin");
    await until(() => document.querySelector("aside nav").innerText.includes("Pinned"));
    assert.equal((await state()).chats[0].pinned, 1);
  });

  await test("search: results appear as you type and open the chat", async () => {
    await go("/search");
    await page.type('input[aria-label="Search chats"]', "browser");
    await page.waitForSelector("[data-hit] mark.hit");
    await (await page.$("[data-hit]")).click();
    await until(() => location.pathname.startsWith("/chat/"));
  });

  await test("tasks: create from a sentence, run now, archive and unarchive", async () => {
    await go("/tasks");
    await click("button", "New task");
    await click("button", "Daily brief");
    assert.match(await page.$eval('input[aria-label="Describe a task"]', (el) => el.value), /every day at 7 am/);
    await page.$eval('input[aria-label="Describe a task"]', (el) => el.select());
    await page.type('input[aria-label="Describe a task"]', "every day at 6 am prepare a brief of local news");
    await click("button", "Continue");
    await page.waitForSelector("[data-task-draft] #task-cron");
    assert.equal(await page.$eval("#task-cron", (el) => el.value), "0 6 * * *");
    await click("[data-task-draft] button", "Save task");
    await page.waitForSelector('[data-task="Mock task"]');
    await until(() => !!document.querySelector('aside [data-chat-row="Mock task"]'), "task chat listed under Tasks in the sidebar");
    await click('[data-task="Mock task"] button', "Run now");
    await hasText("Last run:");
    await until(() => !!document.querySelector('aside [data-chat-row="Mock task"] [aria-label="Unread"]'));
    await shot("tasks-light");
    await click('[data-task="Mock task"] button', "Archive");
    await hasText("No active tasks.");
    await until(() => !document.querySelector('aside [data-chat-row="Mock task"]'));
    await click("button", "Archived (1)");
    await hasText("Archived: not scheduled");
    await click('[data-task="Mock task"] button', "Unarchive");
    await hasText("No archived tasks.");
    await click("button", "Active");
    await hasText("Next run:");
    await click('[data-task="Mock task"] a', "Mock task");
    await page.waitForSelector("[data-task-header]");
    await hasText("Run of ");
    await sendMessage("what did the brief say?");
    await hasText("This is a mock reply to: what did the brief say?");
  });

  await test("customize: write a skill in the dialog; memory note; install the sample pack", async () => {
    await go("/customize");
    await click("button", "Write a skill");
    await page.type("#skill-name", "Release notes");
    await page.type("#skill-description", "Use when the user asks for release notes or a changelog");
    await page.type("#skill-body", "Group changes under Added, Changed and Fixed.");
    await click('[data-slot="dialog-content"] button', "Save skill");
    await page.waitForSelector('[data-skill="Release notes"]');
    await click('[role="tab"]', "Memory");
    await page.type('input[aria-label="New memory note"]', "I work in Buenos Aires");
    await click("button", "Add");
    await page.waitForSelector("[data-memory]");
    await click('[role="tab"]', "Knowledge");
    await click('[data-pack="sample"] button', "Install");
    await page.waitForSelector('[data-collection="OpenCores guide"]');
    await shot("customize-light");
    // The skill is used automatically and shown as a chip.
    await go("/");
    await sendMessage("write the release notes for version 2");
    await hasText("Used skill: Release notes");
  });

  await test("theme: switch to dark and light in Settings; the choice survives a reload without a flash", async () => {
    await go("/settings");
    await click('[role="radio"]', "Dark");
    await until(() => document.documentElement.classList.contains("dark"));
    await shot("settings-dark");
    // At DOMContentLoaded React has not hydrated yet: the class must already be there.
    await page.goto(APP + "/settings", { waitUntil: "domcontentloaded" });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
    await go("/settings");
    await click('[role="radio"]', "Light");
    await until(() => !document.documentElement.classList.contains("dark"));
    await page.goto(APP + "/", { waitUntil: "domcontentloaded" });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), false);
    await click("aside button", "Theme: Light");
    await until(() => document.documentElement.classList.contains("dark"), "quick toggle in the sidebar");
    await click("aside button", "Theme: Dark");
    await click("aside button", "Theme: System");
  });

  await test("settings: hive status from the daemon, with its switches", async () => {
    await go("/settings");
    await until(() => document.querySelector("[data-hive-status]")?.innerText.includes("Running, 3 peers"));
    assert.equal((await page.$$("[data-peer]")).length, 3);
    await page.click('[data-switch="hive-lend"] [data-slot="switch"]');
    await until(async () => (await fetch("/api/hive/status").then((r) => r.json())).lend === false);
    await page.click('[data-switch="hive-lend"] [data-slot="switch"]');
    await until(async () => (await fetch("/api/hive/status").then((r) => r.json())).lend === true);
  });

  await test("pages: Page toggle, Save as page, sandboxed viewer without network, code view, versions", async () => {
    await go("/");
    await click("button", "Page");
    await sendMessage("make me a page");
    await (await find("button", "Save as page")).click();
    await until(() => location.pathname.startsWith("/pages/"));
    await page.waitForSelector("iframe");
    assert.equal(await page.$eval("iframe", (el) => el.getAttribute("sandbox")), "allow-scripts");
    const frame = page.frames().find((f) => f !== page.mainFrame());
    await frame.waitForFunction(() => document.querySelector("h1")?.textContent.includes("(script ran)"));
    assert.equal(await frame.evaluate(() => window.origin), "null", "the page runs in an opaque origin");
    assert.equal(await frame.evaluate(() => { try { return parent.document.title; } catch { return "blocked"; } }), "blocked");
    assert.equal(await frame.evaluate(() => { try { return String(localStorage.length); } catch { return "blocked"; } }), "blocked");
    await frame.waitForFunction(() => document.body.dataset.net === "blocked");
    assert.ok(!requests.some((u) => u.startsWith("http://127.0.0.1:1/")), "the page's fetch never left the frame");
    await shot("page-view");
    await click("button", "Code");
    assert.match(await page.$eval("[data-page-code]", (el) => el.textContent), /<!doctype html>/);
    await go("/pages");
    await page.waitForSelector("[data-page-card]");
    assert.match(await page.$eval("[data-page-card]", (el) => el.innerText), /Mock page/);
  });

  await test("composer: Think shows a collapsed thinking block; Code shows the run; Ask the hive shows what was sent", async () => {
    await go("/");
    await click("button", "Effort");
    await click('[data-slot="dropdown-menu-item"] span', "Think");
    await click("button", "Code");
    await sendMessage("use python to multiply");
    await hasText("Here is the answer based on the tool result");
    await hasText("Thought for ");
    await page.waitForSelector('[data-step="python"]');
    assert.match(await page.$eval('[data-step="python"]', (el) => el.innerText), /print\(6 \* 7\)[\s\S]*42/);
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes("Let me think about this step by step"), "reasoning text is not kept on the stored message");

    await go("/");
    await click("button", "Ask the hive");
    await sendMessage("which knot holds best");
    await page.waitForSelector('[data-hive="sent"]');
    await hasText("Final answer written from the hive suggestions.");
    const text = await page.$eval('[data-hive="sent"]', (el) => el.textContent);
    assert.match(text, /A question was sent to the hive \(you asked\)/);
    assert.match(text, /Task:\nwhich knot holds best/);
    assert.match(text, /from the hive, unverified/);
    await shot("hive-chat");
  });

  await test("map: centred on the user's area, search, zoom buttons, drag a rectangle, resize and move it, queue two downloads", async () => {
    await go("/map");
    await page.waitForSelector("[data-offline]");
    const where = await page.evaluate(() => fetch("/api/maps/whereami").then((r) => r.json()));
    await until(
      (w) => window.__ocMap && Math.abs(window.__ocMap.getCenter().lat - w.lat) < 0.01 && Math.abs(window.__ocMap.getCenter().lng - w.lon) < 0.01,
      where
    );
    assert.equal(where.source, "timezone", "no registry configured: the time zone table");
    const z0 = await page.evaluate(() => window.__ocMap.getZoom());
    await page.click("[data-zoom-in]");
    await until((z) => window.__ocMap.getZoom() > z + 0.9, z0);
    await page.click("[data-zoom-out]");
    await until((z) => Math.abs(window.__ocMap.getZoom() - z) < 0.05, z0);

    // Place search: as you type, through the stand-in for Nominatim.
    await page.type("[data-place-search]", "Monaco");
    await click("[data-places] button", "Monaco, Monaco");
    await until(() => {
      const c = window.__ocMap.getCenter();
      return Math.abs(c.lat - 43.74) < 0.05 && Math.abs(c.lng - 7.425) < 0.05;
    }, "the map moved to the place");

    // Select area: a real drag on the map.
    await page.click("[data-select-area]");
    await page.waitForSelector("[data-draw-layer]");
    const box = await (await page.$("[data-map]")).boundingBox();
    const at = (dx, dy) => [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
    await page.mouse.move(...at(-150, -100));
    await page.mouse.down();
    await page.mouse.move(...at(0, 0), { steps: 5 });
    await page.mouse.move(...at(100, 80), { steps: 5 });
    await page.mouse.up();
    await page.waitForSelector("[data-selection] [data-handle=se]");
    assert.equal(await page.$("[data-draw-layer]"), null, "drawing ends with the drag");
    await until(() => /Area: [\d.,]+ km²/.test(document.querySelector("[data-km2]")?.textContent || ""));
    const km2 = () => page.$eval("[data-km2]", (el) => Number(el.textContent.replace(/[^\d.]/g, "")));
    const first = await km2();
    assert.ok(first > 1, `a real area: ${first}`);
    await until(() => document.querySelector("[data-estimate]").innerText.includes("1.4 MB"));
    assert.match(await page.$eval("[data-free]", (el) => el.textContent), /Free disk space: [\d.,]+ (GB|MB)/);

    // Resize from the south-east corner: the area grows.
    const se = await (await page.$("[data-handle=se]")).boundingBox();
    await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
    await page.mouse.down();
    await page.mouse.move(se.x + 60, se.y + 50, { steps: 5 });
    await page.mouse.up();
    await until((before) => Number(document.querySelector("[data-km2]").textContent.replace(/[^\d.]/g, "")) > before * 1.2, first);
    // Move it by its middle: same size, other place.
    const west = await page.$eval("#bbox-west", (el) => Number(el.value));
    const rect = await (await page.$("[data-selection]")).boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2 + 40, rect.y + rect.height / 2, { steps: 4 });
    await page.mouse.up();
    await until((w) => Number(document.querySelector("#bbox-west").value) > w, west);

    // Three detail choices; the coordinates are under Advanced.
    assert.deepEqual(await page.$$eval("[data-detail]", (els) => els.map((e) => e.dataset.detail)), ["overview", "streets", "full"]);
    assert.equal(await page.$eval("[data-advanced]", (el) => el.open), false);
    await page.click('[data-detail="overview"] input');
    // For the rendering check the area must be Monaco itself (the stand-in extract is Monaco).
    await page.click("[data-advanced] summary");
    for (const [key, value] of Object.entries({ west: "7.40", south: "43.72", east: "7.45", north: "43.76" })) {
      await page.$eval(`#bbox-${key}`, (el) => el.select());
      await page.type(`#bbox-${key}`, value);
    }
    await page.type("#area-name", "Monaco");
    await page.click("[data-start-download]");
    await page.waitForSelector('[data-area="Monaco"]');
    // A second area queues behind the first.
    await page.click("[data-select-area]");
    await page.waitForSelector("[data-draw-layer]");
    await page.mouse.move(...at(-60, -40));
    await page.mouse.down();
    await page.mouse.move(...at(60, 40), { steps: 6 });
    await page.mouse.up();
    await page.waitForSelector("[data-selection]");
    await page.type("#area-name", "Harbour");
    await page.click("[data-start-download]");
    await page.waitForSelector('[data-area="Harbour"]');
    const statuses = await page.$$eval("[data-area]", (els) => els.map((e) => e.dataset.status));
    assert.ok(statuses.includes("queued") || statuses.every((s) => s === "ready") || statuses.includes("downloading"), statuses.join(","));
    await page.waitForSelector('[data-area="Monaco"][data-status="ready"]');
    await page.waitForSelector('[data-area="Harbour"][data-status="ready"]');
    assert.match(await page.$eval("[data-total]", (el) => el.textContent), /2 maps, /);
    // Downloaded areas are outlined on the map.
    await until(() => window.__ocMap.querySourceFeatures("areas").length >= 2, "two outlines");
  });

  await test("map: open a downloaded map offline, Keep, rename, delete; pin and measure; requests stay on this machine", async () => {
    // Keep protects from deletion.
    await page.click('[data-area="Monaco"] [data-keep]');
    await page.waitForSelector('[data-area="Monaco"][data-kept="yes"]');
    assert.equal(await page.$eval('[data-area="Monaco"] button[aria-label="Delete"]', (el) => el.disabled), true);
    await click('[data-area="Harbour"] button', "Rename map");
    await page.waitForSelector('[data-slot="dialog-content"] input');
    await page.$eval('[data-slot="dialog-content"] input', (el) => el.select());
    await page.type('[data-slot="dialog-content"] input', "Old port");
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-area="Old port"]');
    await click('[data-area="Old port"] button', "Delete");
    await until(() => !document.querySelector('[data-area="Old port"]'));

    const before = requests.length;
    await click('[data-area="Monaco"] button', "Open");
    if (process.env.OPENCORES_TEST_PMTILES) {
      await until(() => window.__ocMap?.isStyleLoaded() && window.__ocMap.areTilesLoaded() && window.__ocMap.queryRenderedFeatures().length > 20);
      const layers = await page.evaluate(() => [...new Set(window.__ocMap.queryRenderedFeatures().map((f) => f.sourceLayer))].filter(Boolean));
      assert.ok(layers.includes("roads") && layers.includes("earth"), "roads and land are drawn: " + layers.join(","));
    } else console.log("      (OPENCORES_TEST_PMTILES not set: tiles are filler, rendering not checked)");
    assert.match(await page.$eval(".maplibregl-ctrl-attrib", (el) => el.innerText), /OpenStreetMap contributors[\s\S]*Protomaps/);
    assert.ok(await page.$(".maplibregl-ctrl-scale"), "scale bar");

    const box = await (await page.$("[data-map]")).boundingBox();
    const at = (dx, dy) => [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
    await page.mouse.move(...at(0, 0));
    await until(() => /43\.7\d+, 7\.4\d+/.test(document.body.innerText), "coordinates under the cursor");
    await click("button", "Pin");
    await page.mouse.click(...at(40, 30));
    await page.waitForSelector('[data-slot="dialog-content"] textarea');
    await page.type('[data-slot="dialog-content"] textarea', "Meeting point");
    await click('[data-slot="dialog-content"] button', "Add pin");
    await page.waitForSelector('[data-pin="Meeting point"]');
    await click("button", "Measure");
    await page.mouse.click(...at(-120, -60));
    await page.mouse.click(...at(120, 60));
    await page.waitForSelector("[data-distance]");
    assert.match(await page.$eval("[data-distance]", (el) => el.textContent), /Distance: [\d.]+ (m|km)/);
    await sleep(500);
    await shot("map-light");
    await click("aside button", "Theme: Light"); // the quick toggle goes light -> dark
    await until(() => document.documentElement.classList.contains("dark"));
    await until(() => window.__ocMap.isStyleLoaded() && window.__ocMap.getStyle().layers.some((l) => l.id === "earth"));
    await sleep(1500);
    await shot("map-dark");
    const outside = requests.slice(before).filter((u) => !u.startsWith(APP) && !u.startsWith("data:") && !u.startsWith("blob:"));
    assert.deepEqual(outside, [], "requests that left this machine");
    assert.ok(requests.some((u) => u.includes("/api/maps/files/")), "tiles were read from the downloaded file");
  });

  await test("maths reasoning: Settings choice (Extended by default); 'thinking longer' with a clock; Stop; the landing note", async () => {
    await go("/settings");
    await page.waitForSelector('[data-section="maths"] [data-maths-option="extended"][aria-checked="true"]');
    assert.match(await page.$eval('[data-section="maths"]', (el) => el.innerText), /more accurate, but slower \(on an 8 GB laptop a hard problem can take several minutes\)/);
    await page.click('[data-maths-option="fast"]');
    await page.waitForSelector('[data-maths-option="fast"][aria-checked="true"]');
    assert.equal((await page.evaluate(() => fetch("/api/settings").then((r) => r.json()))).mathsReasoning, "fast");
    await page.click('[data-maths-option="extended"]');
    await page.waitForSelector('[data-maths-option="extended"][aria-checked="true"]');

    const engine = () => {
      try {
        return execFileSync("pgrep", ["-f", "learn --json answer budget"], { encoding: "utf8" }).trim().length > 0;
      } catch {
        return false;
      }
    };
    await go("/");
    await sendMessage("slowmaths: how much is 12 times 13?");
    await page.waitForSelector('[data-maths="running"]');
    assert.match(await page.$eval('[data-maths="running"]', (el) => el.innerText), /Thinking longer on this maths problem \(up to 8,192 tokens\)\s*\d/);
    assert.equal(engine(), true, "the budget runs in the engine");
    await page.click("[data-stop]");
    await until(() => !document.querySelector('[data-maths="running"]'));
    for (let i = 0; i < 30 && engine(); i++) await sleep(100);
    assert.equal(engine(), false, "Stop ended it");

    await go("/");
    await sendMessage("How many apples is 3 times 4 apples? landme");
    await hasText("The reasoning reached its limit; this is the best answer from what was worked out.");
    await page.waitForSelector('[data-maths="done"][data-landed]');
    assert.match(await page.$eval('[data-maths="done"]', (el) => el.innerText), /Maths reasoning: Extended \(recommended\), 8,200 tokens/);
    // Keep thinking: the same reasoning goes on; the answer is replaced and says so.
    assert.match(await page.$eval("[data-keep-thinking]", (el) => el.innerText), /Keep thinking \(up to 1\d,\d{3} tokens\)/);
    await page.click("[data-keep-thinking]");
    await hasText("the same reasoning was continued");
    await until(() => document.body.innerText.includes("boxed{12}") || document.body.innerText.includes("12"));
    assert.equal(await page.$("[data-keep-thinking]"), null, "nothing more to continue");
    assert.equal(await page.$$eval('[data-role="assistant"]', (els) => els.length), 1, "one answer, replaced");
    // Settings: Long sits between Extended and Fast; on this (8 GB) test machine it is capped, with the reason.
    await go("/settings");
    assert.deepEqual(await page.$$eval("[data-maths-option]", (els) => els.map((e) => e.getAttribute("data-maths-option"))), ["extended", "long", "fast", "off"]);
    assert.match(await page.$eval('[data-maths-hint="long"]', (el) => el.innerText), /On this computer \(8 GB\) up to about 15,500 tokens/);
  });

  await test("python: a running step shows a ticking timer, and Stop kills the process", async () => {
    await go("/");
    await click("button", "Code");
    await sendMessage("sleepy python job");
    await page.waitForSelector('[data-step="python"][data-running] [data-step-time]');
    const t1 = await page.$eval("[data-step-time]", (el) => el.textContent);
    await sleep(2100);
    const t2 = await page.$eval("[data-step-time]", (el) => el.textContent);
    assert.notEqual(t1, t2, `the timer ticks (${t1} -> ${t2})`);
    const running = () => {
      try {
        return execFileSync("pgrep", ["-f", "opencores-py-"], { encoding: "utf8" }).trim().length > 0;
      } catch {
        return false;
      }
    };
    assert.equal(running(), true, "the Python process runs");
    await page.click("[data-stop]");
    await until(() => !document.querySelector('[data-step="python"][data-running]'));
    for (let i = 0; i < 30 && running(); i++) await sleep(100);
    assert.equal(running(), false, "Stop killed the Python process");
  });

  await test("chat: leaving the page does not stop an answer; coming back follows it to the end", async () => {
    await go("/");
    await sendMessage("slow please, then leave");
    await until(() => document.body.innerText.includes("word3"));
    const url = page.url().replace(APP, "");
    await page.goto(APP + "/settings", { waitUntil: "domcontentloaded" }); // a full page load: the tab's stream is gone
    await sleep(800);
    await page.goto(APP + url, { waitUntil: "domcontentloaded" });
    // Still answering: the page attaches, replays what was written, and shows the stored answer at the end.
    await page.waitForFunction(() => document.querySelector("[data-stop]") && document.body.innerText.includes("word3"), { timeout: 10_000 });
    await page.waitForFunction(() => [...document.querySelectorAll('[data-role="assistant"]')].some((el) => el.textContent.includes("word79")), { timeout: 30_000 });
    await until(() => !document.querySelector("[data-stop]"));
    await page.reload({ waitUntil: "networkidle2" });
    assert.equal(await page.$$eval('[data-role="assistant"]', (els) => els.filter((el) => el.textContent.includes("word79")).length), 1, "stored once");
  });

  await test("diagrams: mermaid is drawn locally; svg goes through the sandboxed frame, never into the page", async () => {
    await go("/");
    const before = requests.length;
    await click("button", "Diagram");
    await sendMessage("draw the water filtering flow");
    await page.waitForSelector('[data-role="assistant"] [data-mermaid="ok"] svg');
    assert.match(await page.$eval('[data-mermaid="ok"]', (el) => el.textContent), /Water source[\s\S]*Filter[\s\S]*Boil/);
    await go("/");
    await click("button", "Diagram");
    await sendMessage("draw an svg of a battery");
    await page.waitForSelector('[data-role="assistant"] iframe');
    assert.equal(await page.$eval('[data-role="assistant"] iframe', (el) => el.getAttribute("sandbox")), "allow-scripts");
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("svg text")].some((t) => t.textContent === "Battery")), false, "the svg is not in the app's DOM");
    const outside = requests.slice(before).filter((u) => !u.startsWith(APP) && !u.startsWith("data:") && !u.startsWith("blob:") && !u.startsWith("about:"));
    assert.deepEqual(outside, [], "no network for diagrams");
  });

  await test("file inputs: a skill .md, a knowledge file and a zip pack", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opencores-ui-files-"));
    fs.writeFileSync(path.join(dir, "uploaded.md"), "---\nname: Uploaded skill\ndescription: Use when the user uploads things\n---\n\nBe brief.");
    fs.writeFileSync(path.join(dir, "rivers.md"), "# Rivers\n\nThe Paraná is long.");
    fs.mkdirSync(path.join(dir, "uipack"));
    fs.writeFileSync(path.join(dir, "uipack", "pack.json"), JSON.stringify({ name: "UI zip pack", version: "3" }));
    fs.writeFileSync(path.join(dir, "uipack", "a.md"), "# A\n\nText.");
    execFileSync("zip", ["-qr", "uipack.zip", "uipack"], { cwd: dir });
    await go("/customize");
    await (await page.$("[data-skill-upload]")).uploadFile(path.join(dir, "uploaded.md"));
    await page.waitForSelector('[data-skill="Uploaded skill"]');
    await click('[role="tab"]', "Knowledge");
    await click("button", "New collection");
    await page.waitForSelector('[data-slot="dialog-content"] input');
    await page.type('[data-slot="dialog-content"] input', "Field docs");
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-collection="Field docs"]');
    await (await page.$('[data-collection="Field docs"] button[aria-expanded]')).click();
    await page.waitForSelector('[data-collection="Field docs"] [data-doc-upload]');
    await (await page.$('[data-collection="Field docs"] [data-doc-upload]')).uploadFile(path.join(dir, "rivers.md"));
    await until(() => document.querySelector('[data-collection="Field docs"]').innerText.includes("1 document"));
    await (await page.$("[data-pack-upload]")).uploadFile(path.join(dir, "uipack.zip"));
    await page.waitForSelector('[data-collection="UI zip pack"]');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await test("safety notices: pack view, document and source viewers, emergency card, the answer, the map", async () => {
    const pack = await page.evaluate(() =>
      fetch("/api/knowledge/packs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ builtin: "emergency" }) }).then((r) => r.json())
    );
    await page.evaluate((id) => fetch(`/api/knowledge/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ global: true }) }), pack.id);
    await go("/customize");
    await click('[role="tab"]', "Knowledge");
    // The emergency pack is built-in content: not in the Knowledge list, not offered, not counted.
    await page.waitForSelector('[data-collection="OpenCores guide"] [data-source-notice="pack"]');
    assert.equal(await page.$(`[data-collection="${pack.name}"]`), null, "the emergency pack is not listed");
    assert.equal(await page.$('[data-pack^="emergency"]'), null, "and not offered");
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(pack.name), "its name appears nowhere on the page");
    assert.equal(await page.$('[data-collection="Field docs"] [data-source-notice]'), null, "the user's own collections carry no notice");
    assert.equal(await page.$("[data-emergency-card]"), null, "no emergency numbers card on the Knowledge tab");
    // Settings > Advanced: built-in content, collapsed by default, lists it with Remove.
    await go("/settings");
    await page.waitForSelector("[data-builtin-content]");
    assert.equal(await page.$eval("[data-builtin-content]", (el) => el.open), false, "collapsed by default");
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(pack.name), "nothing about the pack is visible before opening");
    await page.click("[data-builtin-content] summary");
    await page.waitForSelector('[data-builtin-pack="emergency"] [data-builtin-remove]');
    assert.match(await page.$eval('[data-builtin-pack="emergency"]', (el) => el.innerText), /Installed, version/);
    // The emergency numbers and the local lookup are there too, and only there.
    await page.waitForSelector("[data-builtin-content] [data-emergency-card]");
    assert.match(await page.$eval("[data-builtin-content] [data-emergency-card]", (el) => el.innerText), /Ambulance\s+107/);
    assert.match(await page.$eval("[data-builtin-content] [data-local-notice-line]", (el) => el.innerText), /Collected automatically, not verified/);
    // An answer that used the pack: the app's own notice under it, and in the source viewer.
    await go("/");
    // The chat's knowledge picker does not offer it either.
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(pack.name), "not in the composer");
    await sendMessage("severe bleeding direct pressure tourniquet");
    await page.waitForSelector("[data-answer-notice]", { timeout: 20_000 });
    assert.match(await page.$eval("[data-answer-notice]", (el) => el.innerText), /has not been reviewed by a professional/);
    await (await page.$("[data-source]")).click();
    await page.waitForSelector('[data-slot="dialog-content"] [data-source-notice="safety"]');
    await page.keyboard.press("Escape");
    await go("/map");
    assert.match(await page.$eval("[data-map-notice]", (el) => el.innerText), /OpenStreetMap can be inaccurate/);
    // Removed from Settings > Advanced; Install puts it back.
    await go("/settings");
    await page.click("[data-builtin-content] summary");
    await page.waitForSelector('[data-builtin-pack="emergency"] [data-builtin-remove]');
    await page.click('[data-builtin-pack="emergency"] [data-builtin-remove]');
    await page.waitForSelector('[data-builtin-pack="emergency"] [data-builtin-install]');
    assert.match(await page.$eval('[data-builtin-pack="emergency"]', (el) => el.innerText), /Not installed/);
  });

  await test("emergencies: no emergency card, numbers, lookup or template on any page (only the collapsed Settings disclosure)", async () => {
    const strings = [/Emergency numbers for/, /Local emergency info/, /Refresh local info/, /Emergency and survival/, /Local emergency info added/];
    const selectors = ["[data-emergency-card]", "[data-local-info]", "[data-local-notice]", '[data-template="local"]', '[data-collection="Local emergency info"]', '[data-pack^="emergency"]'];
    const pages = ["/", "/search", "/projects", "/pages", "/tasks", "/map", "/friends", "/customize", "/learn", "/settings"];
    const check = async (where) => {
      for (const sel of selectors) assert.equal(await page.$(sel), null, `${where}: ${sel}`);
      const text = await page.evaluate(() => document.body.innerText);
      for (const re of strings) assert.ok(!re.test(text), `${where}: ${re}`);
    };
    for (const url of pages) {
      await go(url);
      await sleep(300);
      await check(url);
    }
    // Every tab of Customize.
    await go("/customize");
    for (const tab of await page.$$eval('[role="tab"]', (els) => els.map((el) => el.textContent.trim()))) {
      await click('[role="tab"]', tab);
      await sleep(300);
      await check(`/customize ${tab}`);
    }
    // Settings: the disclosure is closed, and its content is not rendered until it is opened.
    await go("/settings");
    assert.equal(await page.$eval("[data-builtin-content]", (el) => el.open), false);
  });

  await test("new chat: before the terms are accepted, sending shows the terms again, keeps the text and leaves no empty chat", async () => {
    const file = path.join(env.home, "config.json");
    const before = JSON.parse(fs.readFileSync(file, "utf8"));
    const chats = (await state()).chats.length;
    // The documents are no longer accepted (as after a new version) while the page is open.
    await go("/");
    fs.writeFileSync(file, JSON.stringify({ ...before, legal: { terms: "", usagePolicy: "", disclaimer: "", acceptedAt: "" } }));
    await sendMessage("hello before accepting");
    await page.waitForSelector("[data-disclaimer-dialog]");
    assert.equal((await state()).chats.length, chats, "no chat was created");
    assert.equal(await page.$eval('textarea[aria-label="Message"]', (el) => el.value), "hello before accepting", "the text is kept");
    await page.click("[data-disclaimer-tick]");
    await page.click("[data-disclaimer-continue]");
    await until(() => !document.querySelector("[data-disclaimer-dialog]"));
    await page.focus('textarea[aria-label="Message"]');
    await page.keyboard.press("Enter");
    await until(() => location.pathname.startsWith("/chat/"));
    await hasText("This is a mock reply to: hello before accepting");
    // A chat with no messages shows the welcome, not an empty screen.
    const empty = await page.evaluate(() => fetch("/api/chats", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => r.json()));
    await go(`/chat/${empty.id}`);
    await page.waitForSelector("[data-chat-empty]");
    assert.match(await page.$eval("[data-chat-empty]", (el) => el.innerText), /What do you want to work on\?/);
    await page.evaluate((id) => fetch(`/api/chats/${id}`, { method: "DELETE" }), empty.id);
  });

  await test("friends: invite, add by code, thread, Buzz with cooldown, incoming buzz shakes and sounds, mute, reduced motion, requests, block/remove", async () => {
    await go("/friends");
    await click("button", "Create invite code");
    await until(() => (document.querySelector("[data-invite-code]")?.value || "").startsWith("oc1-"));
    await page.type("[data-add-code]", "oc1-friend-code");
    await page.click("[data-add-friend]");
    await page.waitForSelector('[data-friend="Friendly Fede"][data-online="true"]');
    await page.click('[data-friend="Friendly Fede"]');
    await page.type("[data-message-input]", "are you there?");
    await page.click("[data-send-message]");
    await until(() => [...document.querySelectorAll('[data-message="in"]')].some((m) => m.textContent.includes("echo: are you there?")));
    await page.click("[data-buzz]");
    await until(() => document.querySelector("[data-buzz]").disabled && /\d/.test(document.querySelector("[data-buzz]").textContent), "cooldown shown");
    // An incoming buzz: the window shakes and a WebAudio sound plays (counted through a wrapper).
    await page.evaluate(() => {
      window.__sounds = 0;
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor() {
          super();
          window.__sounds++;
        }
      };
    });
    const peer = await page.evaluate(() => fetch("/api/hive/friends").then((r) => r.json()).then((f) => f[0].peerId));
    // The daemon does not replay events: send one only while the page's event stream is connected.
    const event = async (type, data) => {
      await until(() => document.body.dataset.hiveStream === "open");
      return fetch(`${HIVE}/__event`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type, data }) });
    };
    await event("buzz", { peer, name: "Friendly Fede" });
    // Read the animation in the same tick the shake is seen: it lasts about a second.
    const shake = () => until(() => {
      const el = document.querySelector("[data-buzzing]");
      return el ? getComputedStyle(el).animationName : false;
    }).then((h) => h.jsonValue());
    assert.notEqual(await shake(), "none", "the window shakes");
    assert.equal(await page.evaluate(() => window.__sounds), 1, "the sound played");
    await until(() => !document.querySelector("[data-buzzing]"));
    // Reduced motion: no shake. Mute: no sound.
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await event("buzz", { peer, name: "Friendly Fede" });
    assert.equal(await shake(), "none", "no shake with reduced motion");
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
    await until(() => !document.querySelector("[data-buzzing]"));
    await page.evaluate(() => localStorage.setItem("oc-mute-buzz", "1"));
    const sounds = await page.evaluate(() => window.__sounds);
    await event("buzz", { peer, name: "Friendly Fede" });
    await page.waitForSelector("[data-buzzing]");
    assert.equal(await page.evaluate(() => window.__sounds), sounds, "muted: no sound");
    await page.evaluate(() => localStorage.setItem("oc-mute-buzz", "0"));
    // A request from someone else: accept it, then block them; remove Fede.
    await event("friend-request", { peerId: "12D3KooWRequester000000000000000000000000000009", name: "Rita" });
    await page.waitForSelector('[data-request="Rita"]');
    await page.click('[data-request="Rita"] [data-accept]');
    await page.waitForSelector('[data-friend="Rita"]');
    await page.click('[data-friend="Rita"]');
    await page.click("[data-block-friend]");
    await until(() => !document.querySelector('[data-friend="Rita"]'));
    await page.click('[data-friend="Friendly Fede"]');
    await page.click("[data-remove-friend]");
    await until(() => !document.querySelector('[data-friend="Friendly Fede"]'));
  });

  await test("update: a signed release shows a popup that minimises to a badge but stays; Update now shows progress", async () => {
    await fetch(`${HIVE}/__update`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ latest: "0.2.0", updateAvailable: true, signed: true, manifest: { version: "0.2.0", notes: "Faster maps." } }),
    });
    await go("/");
    await page.waitForSelector("[data-update-popup]");
    assert.match(await page.$eval("[data-update-popup]", (el) => el.innerText), /0\.2\.0[\s\S]*Faster maps\./);
    await click("[data-update-popup] button", "Minimize");
    await page.waitForSelector("[data-update-badge]");
    await go("/tasks");
    await page.waitForSelector("[data-update-badge]"); // not dismissed for this version
    assert.equal(await page.$("[data-update-popup]"), null);
    await page.click("[data-update-badge]");
    await page.click("[data-update-now]");
    await page.waitForSelector("[data-update-step]");
    await until(() => /0\.2\.0/.test(document.querySelector("[data-update-popup]")?.innerText || "") && !document.querySelector("[data-update-step]"));
    assert.match(await page.$eval("[data-update-popup]", (el) => el.innerText), /Updated to 0\.2\.0/);
    await fetch(`${HIVE}/__update`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ latest: "0.1.0", updateAvailable: false, signed: false, manifest: null }) });
    fs.rmSync(path.join(env.home, "update-status.json"), { force: true });
  });

  await test("learning: sidebar entry; page with state, placeholder notice, switch, Learn now, kept version, history, rollback, own-runs switch, sharing switches off", async () => {
    await go("/");
    await click("aside a", "Learning");
    await until(() => location.pathname === "/learn");
    await page.waitForSelector("[data-learn-state]");
    assert.match(await page.$eval("[data-learn-state]", (el) => el.innerText), /Learning is off\./);
    assert.match(await page.$eval('[data-learn-notice="placeholder-pack"]', (el) => el.innerText), /Placeholder learning pack/);
    assert.match(await page.$eval("[data-learn-active]", (el) => el.innerText), /Original model/);
    await page.waitForSelector('[data-share-switch="share"]');
    for (const key of ["share", "devices", "friends", "project"])
      assert.equal(await page.$eval(`[data-share-switch="${key}"]`, (el) => el.getAttribute("aria-checked") === "true" || el.hasAttribute("data-checked")), false, `${key} is off by default`);
    assert.match(await page.$eval("[data-learn-disclaimer]", (el) => el.innerText), /Learning is experimental/);
    await shot("learning-off");
    await page.click("[data-learn-switch]");
    await until(() => !/Learning is off/.test(document.querySelector("[data-learn-state]")?.innerText || ""));
    await page.click("[data-learn-now]");
    await page.waitForSelector("[data-learn-last]", { timeout: 180_000 });
    await page.waitForFunction(() => /tested better and is now in use/.test(document.querySelector("[data-learn-last]").innerText), { timeout: 30_000 });
    await until(() => /Version gen-0001/.test(document.querySelector("[data-learn-active]").innerText));
    assert.ok(await page.$('[data-learn-scores] [data-area="coding"]'), "scores per area");
    assert.match(await page.$eval("[data-learn-history]", (el) => el.innerText), /Kept/);
    assert.match(await page.$eval("[data-learn-verify]", (el) => el.innerText), /History checked/);
    assert.match(await page.$eval("[data-learn-report]", (el) => el.innerText), /exercises tried/);
    await shot("learning-kept");
    await page.click('[data-use-version="base"]');
    await page.waitForFunction(() => /Original model/.test(document.querySelector("[data-learn-active]").innerText), { timeout: 60_000 });
    await until(() => /Switched back/.test(document.querySelector("[data-learn-history]").innerText));
    await page.click('[data-use-version="gen-0001"]');
    await page.waitForFunction(() => /Version gen-0001/.test(document.querySelector("[data-learn-active]").innerText), { timeout: 60_000 });
    await page.click("[data-learn-own-runs]");
    await until(() => fetch("/api/learn").then((r) => r.json()).then((s) => s.use_my_code_runs === false));
    await page.click("[data-learn-own-runs]");
    await page.click("[data-learn-switch]");
    await until(() => /Learning is off/.test(document.querySelector("[data-learn-state]").innerText));
  });

  await test("learning together: warnings, pairing a device with a code, a received version tested and used, the per-friend switch", async () => {
    // The original model, so the received version is clearly better than the one in use.
    await page.evaluate(() => fetch("/api/learn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "rollback", target: "base" }) }));
    await go("/learn");
    await page.waitForSelector('[data-section="share"]');
    assert.match(await page.$eval('[data-share-warn="friends"]', (el) => el.innerText), /cannot prove it is safe/);
    assert.match(await page.$eval('[data-share-warn="share"]', (el) => el.innerText), /never your chats, your code/);
    await page.click("[data-add-device]");
    await page.waitForSelector("[data-pair-short]");
    assert.equal(await page.$eval("[data-pair-short]", (el) => el.innerText.trim()), "ABCD-EFGH-JKMN");
    await page.type("[data-pair-input]", "wxyz-wxyz-wxyz");
    await page.click("[data-pair-join]");
    await hasText("That code is wrong or has expired.");
    await page.$eval("[data-pair-input]", (el) => el.select());
    await page.type("[data-pair-input]", "ABCD-EFGH-JKMN");
    await page.click("[data-pair-join]");
    await page.waitForSelector('[data-device="Mock laptop"]');
    await page.click('[data-share-switch="devices"]');
    await until(() => fetch("/api/learn/share").then((r) => r.json()).then((s) => s.switches.receive.devices === true));
    await shot("learning-together");
    // A version arrives from the paired laptop (what the daemon would leave in the inbox), then is tested here.
    execFileSync("python3", ["-m", "learn", "--json", "receive", "mock-offer", "--name", "Mock laptop"], { cwd: ROOT, env: { ...process.env, OPENCORES_HOME: env.home } });
    await page.waitForSelector('[data-share-queue="complete"]', { timeout: 15_000 });
    await page.click("[data-share-test]");
    await page.waitForSelector('[data-share-notice="received_adopted"]', { timeout: 120_000 });
    assert.match(await page.$eval('[data-share-notice="received_adopted"]', (el) => el.innerText), /A version learned by Mock laptop passed this computer's checks and is now in use/);
    assert.match(await page.$eval('[data-received="adopt"]', (el) => el.innerText), /From Mock laptop \(my device\)/);
    await until(() => document.querySelector("[data-received-badge]"));
    await shot("learning-received");
    await page.click('[data-share-switch="devices"]');
    await until(() => fetch("/api/learn/share").then((r) => r.json()).then((s) => s.switches.receive.devices === false));
    await page.click('[data-device="Mock laptop"] [data-remove-device]');
    await until(() => !document.querySelector('[data-device="Mock laptop"]'));
    // Friends: trusting a friend for learning is a separate switch, confirmed with a warning.
    await fetch(`${HIVE}/__friend`, { method: "POST", body: JSON.stringify({ peerId: "12D3KooWTrustUi000000000000000000000000000000000001", name: "Uma", state: "friend", online: true }) });
    await go("/friends");
    await page.waitForSelector('button[data-friend="Uma"]');
    await page.click('button[data-friend="Uma"]');
    await page.waitForSelector("[data-learn-trust]");
    assert.match(await page.$eval("[data-learn-trust-row]", (el) => el.innerText), /Trusted for learning/);
    await page.click("[data-learn-trust]");
    await until(() => fetch("/api/hive/friends").then((r) => r.json()).then((l) => l.find((f) => f.name === "Uma")?.learnTrusted === true));
    await page.click("[data-learn-trust]");
    await until(() => fetch("/api/hive/friends").then((r) => r.json()).then((l) => l.find((f) => f.name === "Uma")?.learnTrusted === false));
  });

  await test("learning: limits in Settings are saved to the engine", async () => {
    await go("/settings");
    await page.waitForSelector('[data-section="learning"] #learn-minutes');
    await page.$eval("#learn-minutes", (el) => el.select());
    await page.type("#learn-minutes", "75");
    await page.click("[data-learn-limits-save]");
    await until(() => fetch("/api/learn").then((r) => r.json()).then((s) => s.limits.max_minutes_per_day === 75));
    assert.ok(await page.$('[data-section="learning"] a[href="/learn"]'));
  });

  await test("learning: the first-start question appears once; Not now keeps learning off", async () => {
    const cfgPath = path.join(env.home, "config.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    fs.writeFileSync(cfgPath, JSON.stringify({ ...cfg, learn: { asked: false } }));
    await go("/");
    await page.waitForSelector("[data-learn-ask]");
    assert.match(await page.$eval("[data-learn-explain]", (el) => el.innerText), /Nothing of this leaves this computer/);
    await shot("learning-ask");
    await page.click("[data-learn-no]");
    await until(() => !document.querySelector("[data-learn-ask]"));
    await go("/");
    await sleep(500);
    assert.equal(await page.$("[data-learn-ask]"), null, "not asked again");
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, "utf8")).learn.asked, true);
  });

  await test("contribution: asked once after the learning question; No keeps it off; the Learning page shows the preview", async () => {
    const file = path.join(env.home, "contribute", "settings.json");
    fs.writeFileSync(file, JSON.stringify({}));
    await go("/");
    await page.waitForSelector("[data-contribute-ask]");
    assert.match(await page.$eval("[data-contribute-explain]", (el) => el.innerText), /Never sent/);
    await shot("contribute-ask");
    await page.click("[data-contribute-no]");
    await until(() => !document.querySelector("[data-contribute-ask]"));
    await go("/");
    await sleep(500);
    assert.equal(await page.$("[data-contribute-ask]"), null, "not asked again");
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.deepEqual([saved.asked, saved.on, saved.tier2], [true, false, false]);
    await go("/learn");
    await page.waitForSelector('[data-section="contribute"]');
    await page.click("[data-contribute-switch]");
    await until(() => fetch("/api/learn/contribute").then((r) => r.json()).then((s) => s.on === true));
    await page.waitForSelector("[data-contribute-unavailable]");
    await page.click("[data-contribute-preview]");
    await page.waitForSelector("[data-contribute-preview-dialog]");
    await shot("contribute-preview");
    await page.keyboard.press("Escape");
    await until(() => !document.querySelector("[data-contribute-preview-dialog]"));
    await page.click("[data-contribute-switch]");
    await until(() => fetch("/api/learn/contribute").then((r) => r.json()).then((s) => s.on === false));
  });

  await test("learning: a notice in the chat while the model is handed over for learning", async () => {
    const file = path.join(env.home, "learn", "handover.json");
    fs.writeFileSync(file, JSON.stringify({ pid: 999999, since: 1, reason: "train" }));
    await go("/");
    await page.waitForSelector("[data-learning-paused]");
    assert.match(await page.$eval("[data-learning-paused]", (el) => el.innerText), /paused while it learns.*Use it now/s);
    await shot("learning-chat-notice");
    fs.rmSync(file);
    await go("/");
    await sleep(500);
    assert.equal(await page.$("[data-learning-paused]"), null);
  });

  await test("low power: sidebar switch, banner, Research and map downloads off; suggested when offline", async () => {
    await go("/");
    await click("aside button", "Low power mode");
    await page.waitForSelector("[data-lowpower-banner]");
    assert.equal(await page.$eval('[data-toggle="research"]', (el) => el.disabled), true);
    await go("/map");
    await page.waitForSelector("[data-select-area]");
    assert.equal(await page.$eval("[data-select-area]", (el) => el.disabled), true);
    await click("[data-lowpower-banner] button", "Turn off");
    await until(() => !document.querySelector("[data-lowpower-banner]"));
    await page.setOfflineMode(true);
    await page.waitForSelector("[data-lowpower-suggest]");
    assert.match(await page.$eval("[data-lowpower-suggest]", (el) => el.innerText), /offline/);
    await click("[data-lowpower-suggest] button", "Hide");
    await until(() => !document.querySelector("[data-lowpower-suggest]"));
    await page.setOfflineMode(false);
  });

  await test("languages: Arabic turns the interface right-to-left; back to English", async () => {
    await go("/settings");
    await page.select("#language", "ar");
    await until(() => document.documentElement.lang === "ar" && document.documentElement.dir === "rtl");
    await page.waitForSelector("aside");
    assert.ok(await page.evaluate(() => document.querySelector("aside").innerText.includes("الإعدادات")), "Arabic labels");
    await page.select("#language", "en");
    await until(() => document.documentElement.lang === "en" && document.documentElement.dir === "ltr");
  });

  await test("dark theme and narrow layout: the sidebar becomes a drawer", async () => {
    const s = await state();
    await go(`/chat/${s.chats.find((c) => !c.task_id).id}`);
    await shot("chat-dark");
    await go("/customize");
    await shot("customize-dark");
    await page.setViewport({ width: 390, height: 800 });
    await go("/tasks");
    assert.ok((await page.$eval("aside", (el) => el.getBoundingClientRect().right)) <= 0, "the sidebar is off screen");
    await click("button", "Open menu");
    await until(() => document.querySelector("aside").getBoundingClientRect().left === 0);
    await sleep(300);
    await shot("mobile-drawer");
    await click("aside a", "Settings");
    await until(() => location.pathname === "/settings" && document.querySelector("aside").getBoundingClientRect().right <= 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no horizontal scroll");
    await shot("mobile-settings");
    await page.setViewport({ width: 1280, height: 860 });
    await go("/");
    await click("aside button", "Collapse sidebar");
    await until(() => document.querySelector("aside").getBoundingClientRect().width < 80);
    await click("aside button", "Expand sidebar");
  });

  await test("no uncaught errors in the page", async () => {
    assert.deepEqual(consoleErrors, []);
  });
} finally {
  await browser.close();
  await env.stop();
}

const failed = results.filter(([, pass]) => !pass);
console.log(`\n${results.length - failed.length} of ${results.length} UI checks passed.`);
process.exit(failed.length ? 1 : 0);
