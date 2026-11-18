import { api, body, HttpError, json } from "@/lib/server/api";
import { acceptLegal, legalStatus, legalTexts } from "@/lib/server/safety";

/** The Terms of Use, Usage Policy and disclaimer: current versions, what was accepted and when, and the texts. */
export const GET = api(() => json({ ...legalStatus(), texts: legalTexts() }));

/** Accepts all three: { accept: true, versions: { terms, usagePolicy, disclaimer } } as they were shown. */
export const POST = api(async (req) => {
  const b = await body(req);
  if (b.accept !== true || !b.versions || typeof b.versions !== "object") throw new HttpError(400, 'Send { "accept": true, "versions": { "terms", "usagePolicy", "disclaimer" } }');
  return json(acceptLegal(b.versions as Record<string, unknown>));
});
