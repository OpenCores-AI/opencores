import { api, json } from "@/lib/server/api";
import { whereAmI } from "@/lib/server/geo";

/** The user's approximate location, for centring the map. See lib/server/geo.ts for where it comes from. */
export const GET = api(async () => json(await whereAmI()));
