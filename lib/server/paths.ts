import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Data directory. Defaults to ~/.opencores, overridable with OPENCORES_HOME. */
export function homeDir(): string {
  const dir = process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export const configPath = () => path.join(homeDir(), "config.json");
export const dbPath = () => path.join(homeDir(), "opencores.db");

/** Downloaded map areas (.pmtiles files). */
export function mapsDir(): string {
  const dir = path.join(homeDir(), "maps");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
/** Map fonts and sprites, downloaded once by the installer. */
export const mapAssetsDir = () => path.join(homeDir(), "map-assets");
export const binDir = () => path.join(homeDir(), "bin");
/** Images that came with knowledge packs, one folder per collection. */
export const packImagesDir = () => path.join(homeDir(), "pack-images");
