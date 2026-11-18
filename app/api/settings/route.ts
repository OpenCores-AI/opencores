import { api, body, HttpError, json } from "@/lib/server/api";
import { loadConfig, MATHS_MODES, updateConfig, type Config, type MathsReasoning } from "@/lib/server/config";
import { mathsLongInfo, modelInfo, reloadModelServer, serveContext } from "@/lib/server/models";
import { anyRunActive } from "@/lib/server/runs";
import { homeDir } from "@/lib/server/paths";
import { isLang } from "@/lib/i18n/languages";

function view(cfg: Config, req: Request) {
  return {
    modelBaseUrl: cfg.modelBaseUrl,
    modelName: cfg.modelName,
    // The model file in use, and the recommended file when it is an earlier default (offer only).
    model: modelInfo(cfg.modelPath),
    apiKey: cfg.apiKey,
    apiBaseUrl: `http://${req.headers.get("host")}/api/v1`,
    lockEnabled: cfg.lock.enabled,
    codeTimeoutSec: cfg.code.timeoutSec,
    codeMaxSteps: cfg.code.maxSteps,
    hiveEnabled: cfg.hive.enabled,
    hiveAskWhenStuck: cfg.hive.askWhenStuck,
    hiveBootstrap: cfg.hive.bootstrap,
    hiveControlPort: cfg.hive.controlPort,
    mapsPlanetUrl: cfg.maps.planetUrl,
    mapsMaxAreaGb: cfg.maps.maxAreaGb,
    lang: cfg.lang,
    telemetryEnabled: cfg.telemetry.enabled,
    telemetryExplorerUrl: cfg.telemetry.explorerUrl,
    updateAuto: cfg.update.auto,
    emergencyCountry: cfg.emergencyCountry,
    localLookupAuto: cfg.localLookup.auto,
    lowPower: cfg.lowPower === true,
    mathsReasoning: cfg.mathsReasoning,
    // What "long" means on this computer, and the context the model server is (re)started with.
    mathsLong: mathsLongInfo(cfg.contextSize),
    modelContext: serveContext(cfg.contextSize, cfg.mathsReasoning),
    dataDir: homeDir(),
  };
}

export const GET = api((req) => json(view(loadConfig(), req)));

const intIn = (value: unknown, min: number, max: number, name: string) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${name} must be a whole number from ${min} to ${max}`);
  return n;
};

export const PATCH = api(async (req) => {
  const b = await body(req);
  if (b.modelBaseUrl !== undefined) {
    try {
      const u = new URL(String(b.modelBaseUrl));
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
    } catch {
      throw new HttpError(400, "Model base URL must be an http(s) URL");
    }
  }
  if (b.modelName !== undefined && (typeof b.modelName !== "string" || !b.modelName.trim()))
    throw new HttpError(400, "Model name is required");
  const timeoutSec = b.codeTimeoutSec !== undefined ? intIn(b.codeTimeoutSec, 10, 1800, "The Python time limit") : undefined;
  const maxSteps = b.codeMaxSteps !== undefined ? intIn(b.codeMaxSteps, 1, 40, "The step limit") : undefined;
  const maxAreaGb = b.mapsMaxAreaGb !== undefined ? intIn(b.mapsMaxAreaGb, 1, 500, "The map area limit") : undefined;
  if (b.mapsPlanetUrl !== undefined && b.mapsPlanetUrl !== "" && !/^https?:\/\/\S+\.pmtiles$/.test(String(b.mapsPlanetUrl)))
    throw new HttpError(400, "The planet URL must be an http(s) URL ending in .pmtiles, or empty for the newest build");
  if (b.lang !== undefined && !isLang(b.lang)) throw new HttpError(400, "Unknown language");
  if (b.mathsReasoning !== undefined && !MATHS_MODES.includes(b.mathsReasoning as MathsReasoning))
    throw new HttpError(400, `mathsReasoning must be one of: ${MATHS_MODES.join(", ")}`);
  // Switching to or from "long" on a machine where it changes the model server's context means a restart of the
  // model server: done here, explicitly, and refused while a chat is answering (it would cut that answer off).
  const before = loadConfig();
  const restart =
    b.mathsReasoning !== undefined &&
    serveContext(before.contextSize, String(b.mathsReasoning)) !== serveContext(before.contextSize, before.mathsReasoning);
  if (restart && anyRunActive()) throw new HttpError(409, "A chat is still answering. Changing this setting restarts the model, so try again when the answer is finished.");
  if (b.emergencyCountry !== undefined && !/^([A-Z]{2})?$/.test(String(b.emergencyCountry))) throw new HttpError(400, "emergencyCountry must be a two-letter country code");
  let bootstrap: string[] | undefined;
  if (b.hiveBootstrap !== undefined) {
    if (!Array.isArray(b.hiveBootstrap) || b.hiveBootstrap.some((a) => typeof a !== "string" || !a.startsWith("/") || a.length > 300))
      throw new HttpError(400, "Bootstrap addresses must be multiaddrs, one per line, each starting with /");
    bootstrap = (b.hiveBootstrap as string[]).map((a) => a.trim()).filter(Boolean).slice(0, 32);
  }
  const cfg = updateConfig((c) => {
    if (b.modelBaseUrl !== undefined) c.modelBaseUrl = String(b.modelBaseUrl).trim().replace(/\/+$/, "");
    if (b.modelName !== undefined) c.modelName = String(b.modelName).trim();
    if (timeoutSec !== undefined) c.code.timeoutSec = timeoutSec;
    if (maxSteps !== undefined) c.code.maxSteps = maxSteps;
    if (b.hiveEnabled !== undefined) c.hive.enabled = b.hiveEnabled === true;
    if (b.hiveAskWhenStuck !== undefined) c.hive.askWhenStuck = b.hiveAskWhenStuck === true;
    if (bootstrap) c.hive.bootstrap = bootstrap;
    if (b.lang !== undefined) c.lang = String(b.lang);
    if (b.mathsReasoning !== undefined) c.mathsReasoning = b.mathsReasoning as MathsReasoning;
    if (b.telemetryEnabled !== undefined) c.telemetry.enabled = b.telemetryEnabled === true;
    if (b.updateAuto !== undefined) c.update.auto = b.updateAuto === true;
    if (b.localLookupAuto !== undefined) c.localLookup.auto = b.localLookupAuto === true;
    if (b.emergencyCountry !== undefined) c.emergencyCountry = String(b.emergencyCountry);
    if (maxAreaGb !== undefined) c.maps.maxAreaGb = maxAreaGb;
    if (b.mapsPlanetUrl !== undefined) c.maps.planetUrl = String(b.mapsPlanetUrl).trim();
  });
  if (restart) reloadModelServer();
  return json({ ...view(cfg, req), ...(restart ? { modelRestart: { context: serveContext(cfg.contextSize, cfg.mathsReasoning) } } : {}) });
});
