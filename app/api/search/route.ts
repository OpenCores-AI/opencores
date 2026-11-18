import { api, json } from "@/lib/server/api";
import { searchChats } from "@/lib/server/store";

/** Full-text search over chat titles and messages. Matches are wrapped in \u0002 ... \u0003. */
export const GET = api((req) => json(searchChats((new URL(req.url).searchParams.get("q") || "").slice(0, 200))));
