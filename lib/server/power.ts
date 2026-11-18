import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isLowPower, setLowPower } from "../../scripts/lowpower.mjs";

// Low power mode and the battery. The mode itself lives in scripts/lowpower.mjs so the
// command line and the app do exactly the same thing.

export const lowPower = (): boolean => isLowPower();
export const switchLowPower = (on: boolean): Promise<boolean> => setLowPower(on);

/** What the model may produce in low power mode. */
export const LOW_POWER_MAX_TOKENS = 512;

export type Battery = { percent: number; onBattery: boolean } | null;
let cached: { at: number; value: Battery } | null = null;

/** The battery level, when this machine has one and it can be read. Null otherwise. */
export function battery(): Battery {
  // "25,battery" or "80,ac": lets tests and odd machines state it.
  const forced = process.env.OPENCORES_BATTERY;
  if (forced) {
    const [pct, source] = forced.split(",");
    return Number.isFinite(Number(pct)) ? { percent: Number(pct), onBattery: source === "battery" } : null;
  }
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  let value: Battery = null;
  try {
    if (process.platform === "darwin") {
      const out = execFileSync("pmset", ["-g", "batt"], { encoding: "utf8", timeout: 3000 });
      const pct = out.match(/(\d{1,3})%/);
      if (pct) value = { percent: Number(pct[1]), onBattery: /'Battery Power'/.test(out) };
    } else if (process.platform === "linux") {
      const base = "/sys/class/power_supply";
      const name = fs.readdirSync(base).find((n) => /^BAT/i.test(n));
      if (name) {
        const pct = Number(fs.readFileSync(path.join(base, name, "capacity"), "utf8").trim());
        const status = fs.readFileSync(path.join(base, name, "status"), "utf8").trim();
        if (Number.isFinite(pct)) value = { percent: pct, onBattery: status === "Discharging" };
      }
    }
  } catch {}
  cached = { at: Date.now(), value };
  return value;
}
