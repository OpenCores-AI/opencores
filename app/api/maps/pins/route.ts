import { api, body, HttpError, json } from "@/lib/server/api";
import { addPin, listPins } from "@/lib/server/maps";

export const GET = api(() => json(listPins()));

export const POST = api(async (req) => {
  const b = await body(req);
  const lng = Number(b.lng);
  const lat = Number(b.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) throw new HttpError(400, "lng and lat are required");
  return json(addPin(lng, lat, typeof b.note === "string" ? b.note.slice(0, 500) : ""), 201);
});
