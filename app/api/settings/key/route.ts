import { api, json } from "@/lib/server/api";
import { newApiKey, updateConfig } from "@/lib/server/config";

/** Replaces the API key. Clients using the old key stop working. */
export const POST = api(() => {
  const cfg = updateConfig((c) => {
    c.apiKey = newApiKey();
  });
  return json({ apiKey: cfg.apiKey });
});
