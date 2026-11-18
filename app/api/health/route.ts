import { api, json } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";

/** Reports whether the model server answers. */
export const GET = api(async () => {
  const { modelBaseUrl } = loadConfig();
  try {
    const res = await fetch(modelBaseUrl.replace(/\/+$/, "") + "/models", { signal: AbortSignal.timeout(3000) });
    return json({ model: res.ok, modelBaseUrl });
  } catch {
    return json({ model: false, modelBaseUrl });
  }
});
