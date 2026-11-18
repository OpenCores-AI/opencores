import { api, body, json } from "@/lib/server/api";
import { updateConfig } from "@/lib/server/config";
import { dismissLocalNotice, localInfoStatus, refreshLocalInfo } from "@/lib/server/local-info";

/** State of the automatic local emergency lookup. */
export const GET = api(() => json(localInfoStatus()));

/** {refresh:true} runs it now in the background; {dismiss:true} hides the notice; {auto} switches the automatic run. */
export const POST = api(async (req) => {
  const b = await body(req);
  if (typeof b.auto === "boolean") {
    const auto = b.auto;
    updateConfig((c) => {
      c.localLookup.auto = auto;
    });
  }
  if (b.dismiss === true) dismissLocalNotice();
  if (b.refresh === true) void refreshLocalInfo();
  return json(localInfoStatus(), b.refresh === true ? 202 : 200);
});
