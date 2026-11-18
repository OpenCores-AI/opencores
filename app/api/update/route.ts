import { api, json } from "@/lib/server/api";
import { hiveFetch } from "@/lib/server/hive";
import { startUpdate, updateRun } from "@/lib/server/update";

/** What the hive daemon knows about releases, plus the state of an update that was started here. */
export const GET = api(async () => {
  let info: unknown = null;
  try {
    const res = await hiveFetch("/update");
    if (res.ok) info = await res.json();
  } catch {}
  return json({ info, run: updateRun() });
});

/** "Update now": runs `opencores update`. Only ever called from the button (or when update.auto is on). */
export const POST = api(() => json({ started: startUpdate(), run: updateRun() }, 202));
