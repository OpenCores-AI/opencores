import { api, body, json, str } from "@/lib/server/api";
import { activeMemory, addMemory, listMemory, MEMORY_BUDGET_CHARS } from "@/lib/server/library";

/** All notes, plus the ids of enabled notes that do not fit the budget and are left out. */
export const GET = api(() => json({ notes: listMemory(), dropped: activeMemory().dropped, budgetChars: MEMORY_BUDGET_CHARS }));

export const POST = api(async (req) => json(addMemory(str((await body(req)).text, "text", 1000)), 201));
