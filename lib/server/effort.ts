export type Effort = "quick" | "think" | "deep";
export type EffortSetting = Effort | "auto";

const COMPLEX_WORDS =
  /\b(prove|proof|derive|design|architect|debug|optimi[sz]e|refactor|why|explain why|trade-?offs?|compare|analy[sz]e|step by step|algorithm|complexity|demuestra|diseña|depura|optimiza|por qué|analiza|compara)\b/i;
const LONG_PROMPT_CHARS = 600;

/**
 * The whole "Auto" heuristic. Auto starts in Quick and moves to Think when the message looks
 * complex: it is long, or it uses words that signal reasoning work (prove, design, debug,
 * optimize, why, ...). Auto never picks Deep; that is the user's choice. The other trigger,
 * two failed Python runs in Code mode, is applied by the agent loop with shouldEscalate().
 */
export function chooseEffort(message: string): { effort: Effort; reason: string } {
  if (message.length > LONG_PROMPT_CHARS) return { effort: "think", reason: "long message" };
  const word = message.match(COMPLEX_WORDS)?.[0];
  if (word) return { effort: "think", reason: `the message says "${word.toLowerCase()}"` };
  return { effort: "quick", reason: "simple message" };
}

/** Auto only: after two failed runs in Code mode, switch from Quick to Think. */
export const shouldEscalate = (setting: EffortSetting, current: Effort, failedRuns: number) =>
  setting === "auto" && current === "quick" && failedRuns >= 2;

/** Request fields for each effort level (llama-server with a ChatML-style chat template). */
export function effortParams(effort: Effort): Record<string, unknown> {
  return effort === "quick"
    ? { chat_template_kwargs: { enable_thinking: false } }
    : { chat_template_kwargs: { enable_thinking: true }, max_tokens: 8192 };
}
