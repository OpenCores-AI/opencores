import { api, body, HttpError, json } from "@/lib/server/api";
import { updateConfig } from "@/lib/server/config";
import { learn } from "@/lib/server/learn";
import { deleteUnkeptAreas } from "@/lib/server/maps";
import { syncScheduler } from "@/lib/server/scheduler";
import { deleteAllData } from "@/lib/server/store";

export const POST = api(async (req) => {
  const b = await body(req);
  if (b.confirm !== "DELETE") throw new HttpError(400, 'Send {"confirm": "DELETE"} to delete all data');
  deleteAllData();
  const maps = deleteUnkeptAreas(); // maps marked Keep stay
  syncScheduler();
  // Learning: stops a run, deletes the learned versions, history, reports and settings, and puts the
  // original model back. The learning pack and the downloaded training tools stay.
  const learned = await learn<{ ok?: boolean; removed?: string[] }>(["forget"], 120_000);
  updateConfig((c) => {
    c.learn = { asked: false };
  });
  return json({ ok: true, mapsDeleted: maps, learning: learned.data?.ok === true || !!learned.noPython });
});
