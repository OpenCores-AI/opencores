import { api, json } from "@/lib/server/api";
import { emergencyInfo } from "@/lib/server/emergency";

/** The emergency numbers card: the user's country (setting or time zone guess) and its numbers. */
export const GET = api(() => json(emergencyInfo()));
