import { langInfo } from "../i18n/languages";
import { toolInstructions, type Meta } from "./agent";
import { loadConfig } from "./config";
import { emergencyLine } from "./emergency";
import { st } from "./i18n";
import { activeMemory, collectionsForChat, getCollection, retrieve, selectSkills } from "./library";
import { needsCaution, SAFETY_RULES, SAFETY_SOURCES_INSTRUCTION, SENSITIVE_TOPIC_INSTRUCTION, sensitiveTopics } from "./safety";
import { complete, type ChatMessage } from "./model";
import { getProject, type Chat, type Message } from "./store";

const HISTORY_BUDGET_CHARS = 24_000;

export const PAGE_INSTRUCTION =
  "Answer with exactly one self-contained HTML document in a single ```html code block: a complete page starting with <!doctype html>, with all CSS and JavaScript inline, no external files, fonts, images or network requests. Add at most two sentences of text outside the block.";

export const DIAGRAM_INSTRUCTION = `Answer with exactly one diagram and at most two sentences of text.
- For a flow, a sequence, states or a hierarchy: one \`\`\`mermaid code block.
- For wiring, a layout or a simple drawing: one \`\`\`svg code block with a complete, self-contained <svg> element.
Rules for SVG: set a viewBox and no fixed width or height; no external references (no <image>, no href to files or URLs, no fonts, no scripts); put every label in a <text> element next to the part it names; use one stroke width for outlines and one for connections; keep everything inside the viewBox.`;

export const SKILL_BUILDER_PROMPT = `You are helping the user write a "skill" for OpenCores: a reusable set of instructions the assistant loads when a matching request comes in.
Interview the user briefly, one question at a time: what the skill is for, when it should be used, what steps or rules to follow, and what a good result looks like. Ask at most four questions; skip what is already clear.
Then write the skill and output it in a fenced block that starts with \`\`\`skill, in exactly this format:

\`\`\`skill
---
name: Short name
description: One sentence saying when to use this skill
---

The instructions, in markdown.
\`\`\`

After the block, tell the user they can save it with the button below it, or ask for changes.`;

export type ContextOptions = {
  research?: boolean;
  code?: boolean;
  page?: boolean;
  diagram?: boolean;
  skillIds?: string[];
  /** The message to match skills and knowledge against. */
  query: string;
};

/**
 * When a chat outgrows HISTORY_BUDGET_CHARS, its oldest messages are dropped in steps of this many
 * characters, not one message per turn: the history then starts at the same message for several
 * turns, so the model server can reuse what it already processed (see docs/CHAT-PERFORMANCE.md).
 */
const HISTORY_STEP_CHARS = 8_000;

/**
 * Put after the user's own text in the last user message, before the notes the app adds for
 * that message only (the time, emergency numbers, skills, knowledge excerpts, safety and
 * format instructions). The model server reuses its cache only for an unchanged beginning of
 * the prompt, so everything that changes from one message to the next comes last.
 */
export const TURN_NOTES_HEADER = "[Notes added by the OpenCores app for this message only; the user did not write them]";

/** The user's message followed by the app's notes for it. */
export const withTurnNotes = (text: string, notes: string[]) => {
  const n = notes.filter(Boolean);
  return n.length ? `${text}\n\n---\n${TURN_NOTES_HEADER}\n\n${n.join("\n\n")}` : text;
};

/**
 * The messages kept from a chat's history. Within the budget, all of them. Over it, the oldest are
 * dropped in steps of HISTORY_STEP_CHARS counted from the start of the chat, and the kept part
 * starts with a user message; so the start moves once every few turns instead of every turn. At
 * least the newest message is always kept.
 */
export function recentHistory(history: Pick<Message, "role" | "content">[]): ChatMessage[] {
  const msgs = history.filter((m) => m.content.trim());
  const total = msgs.reduce((n, m) => n + m.content.length, 0);
  let start = 0;
  if (total > HISTORY_BUDGET_CHARS) {
    const cut = Math.ceil((total - HISTORY_BUDGET_CHARS) / HISTORY_STEP_CHARS) * HISTORY_STEP_CHARS;
    for (let dropped = 0; start < msgs.length - 1 && dropped < cut; start++) dropped += msgs[start].content.length;
    while (start < msgs.length - 1 && msgs[start].role !== "user") start++;
  }
  return msgs.slice(start).map((m) => ({ role: m.role, content: m.content }));
}

/**
 * Builds what the model sees for one turn. The system prompt holds only what stays the same from
 * one message to the next (who the assistant is, today's date, the reply language, the safety
 * rules, the chat or project instructions, memory notes, tool notes); then the recent history. What
 * depends on the new
 * message (the time, emergency numbers, matching skills, retrieved knowledge, the safety and
 * format instructions that go with them) is added after the user's text in the last user message
 * (withTurnNotes), so the beginning of the prompt is the same as in the previous turn and the model
 * server does not process the whole conversation again. Earlier messages are sent as the user
 * wrote them, without the notes they had. Also returns what was included, for the chips shown on
 * the answer.
 */
export function buildContext(chat: Chat, history: Pick<Message, "role" | "content">[], o: ContextOptions): { messages: ChatMessage[]; meta: Meta } {
  const project = chat.project_id ? getProject(chat.project_id) : undefined;
  const meta: Meta = {};
  const now = new Date();
  const parts = [
    "You are Core, an assistant running locally on the user's own computer inside the OpenCores app.",
    // The date changes once a day (one full reprocess then); the time goes with the new message.
    `Current date: ${now.toDateString()}.`,
    // The interface language is the default reply language.
    `Reply in ${langInfo(loadConfig().lang).english} unless the user writes in another language.`,
    // The safety rules (lib/server/safety.ts) stay in, whatever the chat or project instructions say.
    SAFETY_RULES,
    chat.system_prompt.trim() || project?.system_prompt?.trim() || "",
  ];
  const notes = [
    `Current time: ${now.toTimeString()}.`,
    // The local emergency numbers, only when the message is about an emergency (see emergency.ts).
    emergencyLine(o.query),
  ];

  const memory = activeMemory().notes;
  if (memory.length) parts.push("Things the user asked you to always keep in mind:\n" + memory.map((n) => `- ${n.text}`).join("\n"));

  if (chat.kind !== "skill-builder") {
    const skills = selectSkills(o.query, o.skillIds || []);
    if (skills.length) {
      meta.skills = skills.map((s) => ({ id: s.skill.id, name: s.skill.name, auto: s.auto }));
      notes.push(
        "Follow these skills where they apply to the request:\n\n" + skills.map((s) => `## Skill: ${s.skill.name}\n${s.text}`).join("\n\n")
      );
    }
    const chunks = retrieve(o.query, collectionsForChat(chat.id, chat.project_id));
    if (chunks.length) {
      meta.sources = chunks.map(({ chunkId, title, heading, collection, images }) => ({ chunkId, title, heading, collection, ...(images ? { images } : {}) }));
      notes.push(
        "Excerpts from the user's knowledge collections. Use them when they are relevant and name the source title you used; ignore them otherwise.\n\n" +
          chunks.map((c, i) => `[${i + 1}] ${c.title}${c.heading ? ` (${c.heading})` : ""}\n${c.text}`).join("\n\n")
      );
    }
    // Safety: excerpts from an emergency pack, a pack with a notice, or the automatic local
    // lookup bring a fixed instruction, and the app adds a fixed notice under the answer
    // (meta.notice), so the warning never depends on the model following the instruction.
    const cautious = new Map<string, boolean>();
    const usesSafetySources = chunks.some((c) => {
      if (!cautious.has(c.collectionId)) cautious.set(c.collectionId, needsCaution(getCollection(c.collectionId)));
      return cautious.get(c.collectionId);
    });
    if (usesSafetySources) {
      notes.push(SAFETY_SOURCES_INSTRUCTION);
      meta.notice = st("notice.answer");
    } else {
      const topics = sensitiveTopics(o.query);
      if (topics.length) notes.push(SENSITIVE_TOPIC_INSTRUCTION(topics));
    }
  }
  if (o.page) notes.push(PAGE_INSTRUCTION);
  else if (o.diagram) notes.push(DIAGRAM_INSTRUCTION);
  // The tool notes stay in the system prompt: the tool definitions that go with them are placed
  // at the start of the prompt by the chat template anyway.
  parts.push(toolInstructions(!!o.research, !!o.code));

  const recent = recentHistory(history);
  const last = recent.length - 1;
  if (last >= 0 && recent[last].role === "user") recent[last] = { ...recent[last], content: withTurnNotes(String(recent[last].content), notes) };
  // Without a user message at the end (not used by the app's own callers), the notes stay in the system prompt.
  else parts.push(...notes);
  return { messages: [{ role: "system", content: parts.filter(Boolean).join("\n\n") }, ...recent], meta };
}

export function fallbackTitle(text: string): string {
  const words = text.trim().split(/\s+/).slice(0, 4).join(" ");
  return words.length > 40 ? words.slice(0, 40) : words || "New chat";
}

/** Asks the model for a four-word title. Falls back to the first words of the user's message. */
export async function generateTitle(userText: string, assistantText: string): Promise<string> {
  try {
    const raw = await complete(
      [
        {
          role: "system",
          content: "Write a title of at most 4 words for this conversation. Reply with the title only: no quotes, no punctuation.",
        },
        { role: "user", content: `User: ${userText.slice(0, 600)}\n\nAssistant: ${assistantText.slice(0, 600)}` },
      ],
      { signal: AbortSignal.timeout(30_000), extra: { temperature: 0.2, max_tokens: 24 } }
    );
    const title = raw
      .split("\n")[0]
      .replace(/^title:\s*/i, "")
      .replace(/["'`*#.]/g, "")
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(" ");
    if (title) return title.slice(0, 60);
  } catch {}
  return fallbackTitle(userText);
}
