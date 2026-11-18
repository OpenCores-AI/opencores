import { api, body, HttpError, json, str } from "@/lib/server/api";
import { deletePage, getPage, pageVersions, renamePage } from "@/lib/server/library";

function load(id: string) {
  const page = getPage(id);
  if (!page) throw new HttpError(404, "Page not found");
  return page;
}

export const GET = api((_req, { id }) => json({ page: load(id), versions: pageVersions(id) }));

export const PATCH = api(async (req, { id }) => {
  load(id);
  renamePage(id, str((await body(req)).title, "title", 120));
  return json(getPage(id));
});

export const DELETE = api((_req, { id }) => {
  load(id);
  deletePage(id);
  return json({ ok: true });
});
