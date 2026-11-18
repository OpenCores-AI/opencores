import { api, HttpError, json } from "@/lib/server/api";
import { cancelDownload, getArea } from "@/lib/server/maps";

export const POST = api((_req, { id }) => {
  const area = getArea(id);
  if (!area) throw new HttpError(404, "Area not found");
  if (area.status !== "downloading" && area.status !== "queued") throw new HttpError(400, "This area is not downloading");
  cancelDownload(id);
  return json(getArea(id));
});
