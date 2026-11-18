import { api, HttpError } from "@/lib/server/api";
import { getPage, pageVersions } from "@/lib/server/library";

const EXT = { html: "html", markdown: "md", svg: "svg", mermaid: "mmd" } as const;

/** Downloads one version of a page as a file. Always an attachment, never rendered in the app's origin. */
export const GET = api((req, { id }) => {
  const page = getPage(id);
  if (!page) throw new HttpError(404, "Page not found");
  const versions = pageVersions(id);
  const wanted = Number(new URL(req.url).searchParams.get("version"));
  const version = versions.find((v) => v.version === wanted) || versions[versions.length - 1];
  const name = (page.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "page").slice(0, 60);
  return new Response(version.content, {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${name}.${EXT[page.type]}"`,
      "content-security-policy": "sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
});
