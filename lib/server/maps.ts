import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { HttpError } from "./api";
import { loadConfig } from "./config";
import { db } from "./db";
import { binDir, mapAssetsDir, mapsDir } from "./paths";
import { newId } from "./store";

// Offline maps: areas are cut out of a Protomaps planet build with the go-pmtiles CLI
// (`pmtiles extract`, HTTP range requests) and stored as .pmtiles files in ~/.opencores/maps.

export type Bbox = { west: number; south: number; east: number; north: number };
export type MapArea = Bbox & {
  id: string;
  name: string;
  maxzoom: number;
  bytes: number;
  expected_bytes: number;
  status: "queued" | "downloading" | "ready" | "failed" | "cancelled";
  progress: number;
  error: string | null;
  source: string;
  /** "Keep": the map cannot be deleted, by hand or by "Delete all data", until this is switched off. */
  kept: number;
  created_at: number;
};
export type MapPin = { id: string; lng: number; lat: number; note: string; created_at: number };

export const WARN_BYTES = 2_000_000_000;
export const MAX_ZOOM = 15; // the Protomaps basemap stops at zoom 15
const BUILDS_INDEX = "https://build-metadata.protomaps.dev/builds.json";
const BUILDS_BASE = "https://build.protomaps.com/";

const g = globalThis as unknown as {
  __ocMapJobs?: Map<string, ChildProcess>;
  __ocPlanet?: { url: string; at: number };
};
const jobs = (g.__ocMapJobs ??= new Map<string, ChildProcess>());

export function validBbox(b: Partial<Bbox>): b is Bbox {
  const ok = (n: unknown, min: number, max: number) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
  return ok(b.west, -180, 180) && ok(b.east, -180, 180) && ok(b.south, -85.06, 85.06) && ok(b.north, -85.06, 85.06) && b.west! < b.east! && b.south! < b.north!;
}

/** Validates the bbox and detail level of a download or estimate request. */
export function areaRequest(b: Record<string, unknown>): { bbox: Bbox; maxzoom: number } {
  const bbox = (b.bbox || {}) as Partial<Bbox>;
  if (!validBbox(bbox)) throw new HttpError(400, "The area needs west < east and south < north, in degrees");
  const maxzoom = Number(b.maxzoom);
  if (!Number.isInteger(maxzoom) || maxzoom < 1 || maxzoom > MAX_ZOOM) throw new HttpError(400, `Detail level must be a zoom from 1 to ${MAX_ZOOM}`);
  return { bbox: { west: bbox.west, south: bbox.south, east: bbox.east, north: bbox.north }, maxzoom };
}

/** The go-pmtiles binary: the one the installer put in ~/.opencores/bin, or one on the PATH. */
export function findPmtiles(): string | null {
  const local = path.join(binDir(), "pmtiles");
  if (fs.existsSync(local)) return local;
  const which = spawnSync("sh", ["-c", "command -v pmtiles"], { encoding: "utf8" });
  return which.status === 0 && which.stdout.trim() ? which.stdout.trim() : null;
}

export const assetsInstalled = () => fs.existsSync(path.join(mapAssetsDir(), "fonts")) && fs.existsSync(path.join(mapAssetsDir(), "sprites"));

/**
 * The planet archive areas are cut from: maps.planetUrl from the config, or, when that is
 * empty, the newest daily build listed by Protomaps (https://maps.protomaps.com/builds/).
 * Daily builds are deleted after a while, which is why the default is "newest", not a fixed file.
 */
export async function planetUrl(): Promise<string> {
  const configured = loadConfig().maps.planetUrl.trim();
  if (configured) return configured;
  if (g.__ocPlanet && Date.now() - g.__ocPlanet.at < 6 * 3600_000) return g.__ocPlanet.url;
  const res = await fetch(BUILDS_INDEX, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`The list of map builds returned HTTP ${res.status}`);
  const builds = (await res.json()) as { key: string }[];
  const keys = builds.map((b) => b.key).filter((k) => /^\d{8}\.pmtiles$/.test(k)).sort();
  if (!keys.length) throw new Error("The list of map builds is empty");
  g.__ocPlanet = { url: BUILDS_BASE + keys[keys.length - 1], at: Date.now() };
  return g.__ocPlanet.url;
}

const lon2x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/**
 * A rough size guess without the network: tile counts per zoom times a typical tile size.
 * It can be off by a factor of three either way (cities are heavier, sea is lighter).
 * The real number comes from measureArea().
 */
export function roughBytes(b: Bbox, maxzoom: number): number {
  const perTile = [0, 0, 0, 0, 0, 0, 120e3, 110e3, 100e3, 90e3, 80e3, 70e3, 55e3, 40e3, 35e3, 120e3];
  let total = 1_200_000; // the world tiles of zoom 0-5 that every extract carries
  for (let z = 6; z <= Math.min(maxzoom, MAX_ZOOM); z++) {
    const nx = lon2x(b.east, z) - lon2x(b.west, z) + 1;
    const ny = lat2y(b.south, z) - lat2y(b.north, z) + 1;
    total += nx * ny * perTile[z];
  }
  return Math.round(total);
}

const UNIT: Record<string, number> = { B: 1, kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };
const bboxArg = (b: Bbox) => `--bbox=${b.west},${b.south},${b.east},${b.north}`;

/** The exact archive size, from `pmtiles extract --dry-run` (reads only the planet's directories). */
export function measureArea(b: Bbox, maxzoom: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const bin = findPmtiles();
    if (!bin) return reject(new Error("The pmtiles tool is not installed. Run ./install.sh again."));
    planetUrl().then((url) => {
      const tmp = path.join(mapsDir(), `.dry-${newId()}.pmtiles`);
      const child = spawn(/*turbopackIgnore: true*/ bin, ["extract", url, tmp, bboxArg(b), `--maxzoom=${maxzoom}`, "--dry-run"], { stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      const collect = (d: Buffer) => (out = (out + d.toString("utf8")).slice(-4000));
      child.stdout.on("data", collect);
      child.stderr.on("data", collect);
      const timer = setTimeout(() => child.kill("SIGKILL"), 120_000);
      child.on("error", (err) => reject(err));
      child.on("close", (code) => {
        clearTimeout(timer);
        fs.rmSync(tmp, { force: true });
        const m = out.match(/archive size of ([\d.]+)\s*(B|kB|MB|GB|TB)/);
        if (code === 0 && m) resolve(Math.round(Number(m[1]) * UNIT[m[2]]));
        else reject(new Error("Could not measure the area: " + (out.trim().split("\n").pop() || "no connection to the map server")));
      });
    }, reject);
  });
}

// ---- Areas ------------------------------------------------------------------
export const listAreas = () => db().prepare("SELECT * FROM map_areas ORDER BY created_at DESC").all() as MapArea[];
export const getArea = (id: string) => db().prepare("SELECT * FROM map_areas WHERE id = ?").get(id) as MapArea | undefined;
export const areaFile = (id: string) => path.join(mapsDir(), `${id}.pmtiles`);
const partFile = (id: string) => path.join(mapsDir(), `${id}.part.pmtiles`);
const setArea = (id: string, fields: Partial<MapArea>) => {
  const keys = Object.keys(fields);
  db().prepare(`UPDATE map_areas SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...keys.map((k) => fields[k as keyof MapArea] as string | number | null), id);
};

/** Adds an area to the download queue. Downloads run one at a time, oldest first. */
export function createArea(name: string, b: Bbox, maxzoom: number, expectedBytes: number): MapArea {
  const id = newId();
  db()
    .prepare(
      "INSERT INTO map_areas (id, name, west, south, east, north, maxzoom, expected_bytes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?)"
    )
    .run(id, name, b.west, b.south, b.east, b.north, maxzoom, expectedBytes, Date.now());
  pumpQueue();
  return getArea(id)!;
}

/** Starts the next queued download when nothing is downloading. */
export function pumpQueue() {
  if (jobs.size || loadConfig().lowPower) return; // low power mode holds the queue
  const next = db().prepare("SELECT id FROM map_areas WHERE status = 'queued' ORDER BY created_at ASC, rowid ASC LIMIT 1").get() as { id: string } | undefined;
  if (next) void startDownload(next.id);
}

/** Puts a failed or cancelled area back in the queue. */
export function requeueArea(id: string) {
  setArea(id, { status: "queued", progress: 0, error: null });
  pumpQueue();
}

export const setKept = (id: string, kept: boolean) => setArea(id, { kept: kept ? 1 : 0 });

/** Free space on the disk that holds the maps, in bytes (null if it cannot be read). */
export function freeDiskBytes(): number | null {
  try {
    const s = fs.statfsSync(mapsDir());
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

export const renameArea = (id: string, name: string) => setArea(id, { name });

/**
 * Starts (or restarts) the download of an area as a background job. `pmtiles extract` cannot
 * continue a partial file, so a restart begins again from zero.
 */
export async function startDownload(id: string): Promise<void> {
  const area = getArea(id);
  const bin = findPmtiles();
  if (!area || jobs.has(id)) return;
  const fail = (error: string) => {
    setArea(id, { status: "failed", error });
    pumpQueue();
  };
  if (!bin) return fail("The pmtiles tool is not installed. Run ./install.sh again.");
  // Reserve the slot before the first await, so two queued areas never start together.
  const placeholder = { kill: () => true } as unknown as ChildProcess;
  jobs.set(id, placeholder);
  setArea(id, { status: "downloading", progress: 0, error: null });
  let url: string;
  try {
    url = await planetUrl();
  } catch (err) {
    jobs.delete(id);
    return fail(err instanceof Error ? err.message : "No connection to the map server");
  }
  if (getArea(id)?.status !== "downloading") {
    jobs.delete(id); // cancelled or deleted while the planet URL was being looked up
    return pumpQueue();
  }
  fs.rmSync(partFile(id), { force: true });
  setArea(id, { source: url });
  const child = spawn(/*turbopackIgnore: true*/ bin, ["extract", url, partFile(id), bboxArg(area), `--maxzoom=${area.maxzoom}`], { stdio: ["ignore", "pipe", "pipe"] });
  jobs.set(id, child);
  let tail = "";
  let last = -1;
  const onData = (d: Buffer) => {
    tail = (tail + d.toString("utf8")).slice(-2000);
    // The progress bar is redrawn with \r: "fetching chunks  46% |████  | (620 kB/1.3 MB, ...)".
    const matches = [...tail.matchAll(/fetching chunks\s+(\d+)%/g)];
    const pct = matches.length ? Number(matches[matches.length - 1][1]) : -1;
    if (pct > last) {
      last = pct;
      setArea(id, { progress: pct });
    }
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
  child.on("error", (err) => {
    if (jobs.get(id) === child) jobs.delete(id);
    fail(err.message);
  });
  child.on("close", (code) => {
    if (jobs.get(id) === child) jobs.delete(id);
    const now = getArea(id);
    setTimeout(pumpQueue, 0);
    if (!now) return void fs.rmSync(partFile(id), { force: true }); // deleted meanwhile
    if (now.status !== "downloading") return void fs.rmSync(partFile(id), { force: true }); // cancelled
    if (code === 0 && fs.existsSync(partFile(id))) {
      fs.renameSync(partFile(id), areaFile(id));
      setArea(id, { status: "ready", progress: 100, bytes: fs.statSync(areaFile(id)).size, error: null });
    } else {
      fs.rmSync(partFile(id), { force: true });
      const lines = tail.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l && !l.startsWith("fetching chunks"));
      setArea(id, { status: "failed", error: (lines.pop() || `pmtiles exited with code ${code}`).slice(0, 300) });
    }
  });
}

export function cancelDownload(id: string) {
  setArea(id, { status: "cancelled", error: null });
  jobs.get(id)?.kill("SIGTERM");
  if (!jobs.has(id)) {
    fs.rmSync(partFile(id), { force: true });
    pumpQueue();
  }
}

/** Deletes an area and its file. A kept map is refused. */
export function deleteArea(id: string) {
  const area = getArea(id);
  if (!area) return;
  if (area.kept) throw new HttpError(400, "This map is marked Keep. Switch Keep off to delete it.");
  jobs.get(id)?.kill("SIGTERM");
  db().prepare("DELETE FROM map_areas WHERE id = ?").run(id);
  fs.rmSync(areaFile(id), { force: true });
  if (!jobs.has(id)) fs.rmSync(partFile(id), { force: true });
}

/** For "Delete all data" and any clean-up: removes every map that is not marked Keep. */
export function deleteUnkeptAreas(): number {
  const victims = listAreas().filter((a) => !a.kept);
  for (const a of victims) deleteArea(a.id);
  return victims.length;
}

/** At startup: a download that was running when the app stopped cannot be continued. */
export function recoverMapJobs() {
  for (const area of listAreas()) {
    if (area.status === "downloading" && !jobs.has(area.id)) {
      fs.rmSync(partFile(area.id), { force: true });
      setArea(area.id, { status: "failed", error: "Interrupted: the app was stopped during the download. Restart it to download again." });
    }
  }
  pumpQueue(); // areas that were still waiting in the queue
}

// ---- Pins -------------------------------------------------------------------
export const listPins = () => db().prepare("SELECT * FROM map_pins ORDER BY created_at ASC").all() as MapPin[];
export function addPin(lng: number, lat: number, note: string): MapPin {
  const id = newId();
  db().prepare("INSERT INTO map_pins (id, lng, lat, note, created_at) VALUES (?, ?, ?, ?, ?)").run(id, lng, lat, note, Date.now());
  return db().prepare("SELECT * FROM map_pins WHERE id = ?").get(id) as MapPin;
}
export const updatePin = (id: string, note: string) => db().prepare("UPDATE map_pins SET note = ? WHERE id = ?").run(note, id);
export const deletePin = (id: string) => db().prepare("DELETE FROM map_pins WHERE id = ?").run(id);

// ---- Files ------------------------------------------------------------------
/** Parses a single "bytes=a-b" range. Returns null when the header is absent or unusable. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  let start = m[1] ? Number(m[1]) : size - Number(m[2]);
  let end = m[1] && m[2] ? Number(m[2]) : size - 1;
  start = Math.max(0, start);
  end = Math.min(end, size - 1);
  return start <= end ? { start, end } : null;
}
