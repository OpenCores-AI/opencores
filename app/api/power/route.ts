import { api, body, json } from "@/lib/server/api";
import { pumpQueue } from "@/lib/server/maps";
import { handover } from "@/lib/server/learn";
import { battery, lowPower, switchLowPower } from "@/lib/server/power";

/**
 * Low power mode and the battery level (null when there is no battery or it cannot be read), and
 * whether the learning engine has the model server stopped right now (learning: null when not).
 */
export const GET = api(() => json({ lowPower: lowPower(), battery: battery(), learning: handover() }));

export const POST = api(async (req) => {
  const on = (await body(req)).lowPower === true;
  await switchLowPower(on);
  if (!on) pumpQueue(); // map downloads that waited
  return json({ lowPower: lowPower(), battery: battery(), learning: handover() });
});
