import { api, body, HttpError, json, str } from "@/lib/server/api";
import { listPages, savePage, type PageType } from "@/lib/server/library";
import { getChat } from "@/lib/server/store";

const TYPES = ["html", "markdown", "svg", "mermaid"];

export const GET = api((req) => json(listPages(new URL(req.url).searchParams.get("q") || "")));

/** Saves a page. From a chat that already has a page of this type, it becomes a new version. */
export const POST = api(async (req) => {
  const b = await body(req);
  if (!TYPES.includes(b.type as string)) throw new HttpError(400, "type must be html, markdown, svg or mermaid");
  const chatId = typeof b.chatId === "string" && getChat(b.chatId) ? b.chatId : null;
  const page = savePage({
    type: b.type as PageType,
    content: str(b.content, "content", 2_000_000),
    title: typeof b.title === "string" ? b.title.slice(0, 120) : undefined,
    chatId,
  });
  return json(page, 201);
});
