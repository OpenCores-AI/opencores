#!/usr/bin/env node
// A tiny OpenAI-compatible mock of the model server, for development and tests
// when llama-server and the model file are not available.
//
//   node scripts/mock-model.mjs            # listens on 127.0.0.1:8791
//   MOCK_PORT=9000 node scripts/mock-model.mjs
//
// Behaviour is chosen from the system prompt and from the task: the last user message that
// was written by the user (messages the agent loop injects are skipped).
//   - schedule-parsing system prompt   -> JSON {title, cron, prompt} ("badjson" -> invalid JSON)
//   - title system prompt              -> "Mock Chat Title"
//   - skill-builder system prompt      -> a ```skill block
//   - page instruction in the system   -> a complete ```html document
//   - plan request (Deep)              -> a three-line plan
//   - self-check request (Deep)        -> PASS, or FAIL once when the task says "failcheck"
//   - tools + "search"                 -> web_search tool call, then a final answer
//   - tools + "python"                 -> run_python tool call, then a final answer
//   - tools + "sleepy"                 -> a run_python call that sleeps 45 s (timer and Stop)
//   - diagram instruction in the system -> a ```mermaid block, or ```svg when the task says "svg"
//   - tools + "fallback"               -> a tool call written as plain JSON text
//   - tools + "loop"                   -> keeps calling run_python (step limit)
//   - tools + "hardbug"                -> run_python fails every time, until hive suggestions
//                                         appear; then it runs the first code block from them
//   - tools + "nevercode"              -> answers without running code until told to run it
//   - "thinktag"                       -> reasoning inline as <think>...</think>
//   - "slow"                           -> a long reply with 150 ms between words (also the final answer
//                                         written from hive suggestions: "slowhive")
//   - other tools + "weather"          -> a call to the first tool with {"city":"Paris"}, then an
//                                         answer from the tool result (an outside agent's tools)
//   - a request longer than MOCK_CONTEXT tokens (4 characters each) -> HTTP 400
//                                         exceed_context_size_error, as llama-server answers
//   - anything else                    -> "This is a mock reply to: ..."
// Usage is reported like llama-server: in the response, and in a last chunk when streaming
// with stream_options.include_usage.
// When the request enables thinking (chat_template_kwargs.enable_thinking), reasoning is sent
// first as reasoning_content deltas.
// Test helpers: GET /__requests returns the bodies received, POST /__reset clears them.
import http from "node:http";

const port = Number(process.env.MOCK_PORT || 8791);
let context = Number(process.env.MOCK_CONTEXT || 16384);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const requests = [];
const rawRequests = [];

const INJECTED = /^(Tool result \(|Other machines on the hive|You have used all|You have not run the code|A check of your answer|Before solving, write|Check the answer you just gave)/;
const py = (code) => ({ tool: { name: "run_python", arguments: JSON.stringify({ code }) } });

// The app adds its notes for one message (excerpts, format instructions, ...) after the user's text
// (TURN_NOTES_HEADER in lib/server/context.ts). They count as instructions here, not as the task.
const NOTES = "\n\n---\n[Notes added by the OpenCores app for this message only; the user did not write them]\n\n";
const ownText = (content) => String(content || "").split(NOTES)[0];

function plan(body) {
  const messages = body.messages || [];
  const notes = messages.map((m) => String(m.content || "").split(NOTES)[1] || "").join("\n");
  const system = (messages.find((m) => m.role === "system")?.content || "") + "\n" + notes;
  const last = messages[messages.length - 1] || {};
  const lastText = ownText(last.content);
  const users = messages.filter((m) => m.role === "user").map((m) => ownText(m.content));
  const text = [...users].reverse().find((t) => !INJECTED.test(t)) || "";
  const tools = (body.tools || []).map((t) => t.function.name);
  const said = (prefix) => users.some((u) => u.startsWith(prefix));

  if (/recurring task/i.test(system)) {
    if (/badjson/i.test(text)) return { text: "Sure! Here is the schedule you asked for: every day, {cron: oops" };
    return {
      text: JSON.stringify({ title: "Mock task", cron: "0 6 * * *", prompt: text.replace(/every day at 6 ?am/i, "").trim() || "Do the thing." }),
    };
  }
  if (/Write a title/i.test(system)) return { text: "Mock Chat Title" };
  if (/write a "skill"/i.test(system))
    return {
      text: 'Here is the skill.\n\n```skill\n---\nname: Meeting notes\ndescription: Use when the user asks to turn raw meeting notes into a summary\n---\n\nSummarize the notes as decisions, open questions and action items with owners.\n```\n\nYou can save it with the button below.',
    };
  if (lastText.startsWith("Before solving, write")) return { text: "1. Understand the task\n2. Solve it\n3. Check the result" };
  if (lastText.startsWith("Check the answer you just gave")) return { text: /failcheck/i.test(text) ? "FAIL: the answer misses a detail" : "PASS" };
  if (said("A check of your answer")) return { text: "Revised answer after the check." };
  if (/self-contained HTML document/.test(system))
    return {
      text: 'Here is the page.\n\n```html\n<!doctype html>\n<html>\n<head><title>Mock page</title><style>body{font-family:sans-serif}</style></head>\n<body><h1 id="h">Mock page</h1><script>document.getElementById("h").textContent += " (script ran)";fetch("http://127.0.0.1:1/x").catch(()=>{document.body.dataset.net="blocked"});</script></body>\n</html>\n```',
    };

  if (/hardbug/i.test(text)) {
    if (!tools.includes("run_python")) return { text: "I could not make the code run." };
    const hint = users.find((u) => u.startsWith("Other machines on the hive"));
    if (hint) {
      if (last.role === "tool" && lastText.startsWith("exit code: 0")) return { text: "Fixed with help: the code now runs." };
      const code = hint.match(/```python\n([\s\S]*?)```/)?.[1];
      if (code) return py(code.trim());
    }
    const n = messages.filter((m) => m.role === "tool").length + 1;
    return py(`raise ValueError("boom ${n}")`);
  }
  if (/nevercode/i.test(text) && tools.includes("run_python")) {
    if (last.role === "tool") return { text: "The code ran: " + lastText.slice(0, 60) };
    if (said("You have not run the code")) return py("print('ran after the reminder')");
    return { text: "Here is some code, which I did not run." };
  }
  if (tools.includes("run_python") && /loop/i.test(text)) return py("print('again')");
  if (last.role === "tool") return { text: `Here is the answer based on the tool result: ${lastText.slice(0, 120)}` };
  if (lastText.startsWith("Tool result (")) return { text: `Fallback tool answer: ${lastText.slice(0, 120)}` };
  if (said("Other machines on the hive"))
    return /slowhive/i.test(text)
      ? { text: "Final answer written from the hive suggestions, slowly: " + Array.from({ length: 40 }, (_, i) => `part${i}`).join(" "), delay: 150 }
      : { text: "Final answer written from the hive suggestions." };
  if (tools.includes("web_search") && /local emergency information for /i.test(text)) {
    const place = text.match(/local emergency information for (.+?)\. /i)[1];
    return { tool: { name: "web_search", arguments: JSON.stringify({ query: `${place} civil protection` }) } };
  }
  if (tools.includes("web_search") && /search/i.test(text))
    return { tool: { name: "web_search", arguments: JSON.stringify({ query: "llama.cpp server" }) } };
  if (/Answer with exactly one diagram/.test(system))
    return /svg/i.test(text)
      ? { text: 'A drawing.\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect x="5" y="5" width="110" height="50" fill="none" stroke="black"/><text x="20" y="35">Battery</text></svg>\n```' }
      : { text: "The flow.\n\n```mermaid\nflowchart LR\n  A[Water source] --> B[Filter] --> C[Boil]\n```" };
  if (tools.includes("run_python") && /fallback/i.test(text))
    return { text: '{"tool": "run_python", "args": {"code": "print(1 + 1)"}}' };
  if (tools.includes("run_python") && /sleepy/i.test(text))
    return last.role === "tool" ? { text: "Done sleeping." } : py("import time\nprint('started', flush=True)\ntime.sleep(45)  # sleepy-marker\nprint('woke up')");
  if (tools.includes("run_python") && /python/i.test(text)) return py("print(6 * 7)");
  if (tools.length && !tools.includes("run_python") && /weather/i.test(text))
    return { tool: { name: tools[0], arguments: JSON.stringify({ city: "Paris" }) } };
  if (/thinktag/i.test(text)) return { text: "<think>inline reasoning that must stay hidden</think>Answer after inline thinking." };
  if (/slow/i.test(text)) return { text: Array.from({ length: 80 }, (_, i) => `word${i}`).join(" "), delay: 150 };
  return { text: `This is a mock reply to: ${text.slice(0, 200)}\n\n\`\`\`python\nprint("hello")\n\`\`\`` };
}

const geocodeHits = [];
const searchHits = [];
let searchFail = 0;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const sendJson = (status, data) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };
  if (req.method === "GET" && url.pathname === "/v1/models")
    return sendJson(200, { object: "list", data: [{ id: "core", object: "model", owned_by: "mock" }] });
  if (req.method === "GET" && url.pathname === "/__requests") return sendJson(200, requests);
  // A stand-in for DuckDuckGo's HTML results (OPENCORES_SEARCH_URL points here in tests).
  if (req.method === "POST" && url.pathname === "/__searchfail") {
    searchFail = Number(url.searchParams.get("count") || 1);
    return sendJson(200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/html/") {
    searchHits.push(url.searchParams.get("q"));
    if (searchFail > 0) {
      searchFail--;
      res.writeHead(503);
      return res.end("offline");
    }
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(
      `<div class="result results_links"><a class="result__a" href="https://civil-protection.example/${encodeURIComponent(url.searchParams.get("q") || "")}">Civil protection office</a><a class="result__snippet">Emergency line 103. Radio Nacional AM 870 carries official alerts.</a></div>`
    );
  }
  if (req.method === "GET" && url.pathname === "/__search") return sendJson(200, searchHits);
  // A stand-in for Nominatim's place search (OPENCORES_NOMINATIM_URL points here in tests).
  if (req.method === "GET" && url.pathname === "/search") {
    geocodeHits.push({ q: url.searchParams.get("q"), at: Date.now() });
    if (/monaco/i.test(url.searchParams.get("q") || ""))
      return sendJson(200, [{ display_name: "Monaco, Monaco", boundingbox: ["43.72", "43.76", "7.40", "7.45"], lat: "43.74", lon: "7.42" }]);
    return sendJson(200, []);
  }
  if (req.method === "GET" && url.pathname === "/__geocode") return sendJson(200, geocodeHits);
  if (req.method === "POST" && url.pathname === "/__reset") {
    requests.length = 0;
    rawRequests.length = 0;
    return sendJson(200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return sendJson(400, { error: { message: "invalid JSON" } });
    }
    requests.push(body);
    if (requests.length > 200) requests.shift();
    const promptTokens = Math.ceil(JSON.stringify(body.messages || []).length / 4);
    if (promptTokens > context)
      return sendJson(400, {
        error: { code: 400, message: `request (${promptTokens} tokens) exceeds the available context size (${context} tokens), try increasing it`, type: "exceed_context_size_error", n_prompt_tokens: promptTokens, n_ctx: context },
      });
    const p = plan(body);
    const thinking = body.chat_template_kwargs?.enable_thinking === true ? "Let me think about this step by step." : "";
    const base = { id: "chatcmpl-mock", created: Math.floor(Date.now() / 1000), model: body.model || "core" };
    const toolCalls = p.tool ? [{ index: 0, id: "call_mock_" + requests.length, type: "function", function: p.tool }] : undefined;
    const completionTokens = Math.ceil(((p.text || "").length + thinking.length + (p.tool ? JSON.stringify(p.tool).length : 0)) / 4);
    const usage = { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens };

    if (!body.stream) {
      return sendJson(200, {
        ...base,
        object: "chat.completion",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: p.text ?? null,
              ...(thinking ? { reasoning_content: thinking } : {}),
              ...(toolCalls ? { tool_calls: toolCalls } : {}),
            },
            finish_reason: toolCalls ? "tool_calls" : "stop",
          },
        ],
        usage,
      });
    }

    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    let closed = false;
    res.on("close", () => (closed = true));
    const send = (delta, finish = null) =>
      res.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    send({ role: "assistant" });
    for (const piece of thinking.match(/\S+\s*/g) || []) {
      send({ reasoning_content: piece });
      await sleep(15);
    }
    if (toolCalls) {
      send({ tool_calls: toolCalls });
      send({}, "tool_calls");
    } else {
      for (const piece of p.text.match(/\S+\s*/g) || []) {
        if (closed) return;
        send({ content: piece });
        await sleep(p.delay ?? 10);
      }
      send({}, "stop");
    }
    if (body.stream_options?.include_usage) res.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [], usage })}\n\n`);
    res.write("data: [DONE]\n\n");
    return res.end();
  }
  // Raw completions and token counts, used by the maths reasoning budget (learn/reasoning_budget.py).
  //   "landme" in the prompt   -> the reasoning runs to max_tokens without closing; after the landing sentence, an answer
  //   "slowmaths"              -> answers only after 60 s (Stop while thinking longer)
  //   otherwise                -> a short finished reasoning and "The answer is \boxed{4}."
  // GET /__raw returns the bodies received here.
  if (req.method === "POST" && url.pathname === "/tokenize") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    return sendJson(200, { tokens: Array.from({ length: Math.ceil(String(JSON.parse(raw || "{}").content || "").length / 4) }, () => 1) });
  }
  if (req.method === "GET" && url.pathname === "/__raw") return sendJson(200, rawRequests);
  // The context per request, as llama-server reports it; POST /__ctx?n=24576 stands in for a restart with -c.
  if (req.method === "GET" && url.pathname === "/props") return sendJson(200, { default_generation_settings: { n_ctx: context } });
  if (req.method === "POST" && url.pathname === "/__ctx") {
    context = Number(url.searchParams.get("n")) || 16384;
    return sendJson(200, { n_ctx: context });
  }
  if (req.method === "POST" && url.pathname === "/v1/completions") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || "{}");
    rawRequests.push(body);
    if (rawRequests.length > 100) rawRequests.shift();
    const prompt = String(body.prompt || "");
    const max = Number(body.max_tokens) || 16;
    const reply = (text, tokens, finish) => {
      if (!body.stream)
        return sendJson(200, { id: "cmpl-mock", object: "text_completion", choices: [{ index: 0, text, finish_reason: finish }], usage: { completion_tokens: tokens } });
      res.writeHead(200, { "content-type": "text/event-stream" });
      for (const piece of text.match(/\S+\s*/g) || []) res.write(`data: ${JSON.stringify({ choices: [{ index: 0, text: piece, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, text: "", finish_reason: finish }], usage: { completion_tokens: tokens } })}\n\n`);
      res.end("data: [DONE]\n\n");
    };
    if (/slowmaths/.test(prompt)) {
      let closed = false;
      req.on("close", () => (closed = true));
      res.on("close", () => (closed = true));
      for (let i = 0; i < 600 && !closed; i++) await sleep(100);
      if (closed) return;
    }
    if (/landme/.test(prompt)) {
      if (prompt.includes("I have reached my thinking budget")) return reply(prompt.includes("Keep going.") ? "The answer is \\boxed{9}." : "The answer is \\boxed{7}.", 8, "stop");
      // The first call ends at the open think block; "Keep thinking" sends the reasoning so far after it.
      if (prompt.endsWith("<think>\n")) return reply("Let me try another way. ".repeat(20), max, "length");
      if (/landagain/.test(prompt)) return reply("Keep going. ".repeat(10), max, "length");
      return reply(" Now it works out.\n</think>\n\nThe answer is \\boxed{12}.", 30, "stop");
    }
    return reply("Plan: add the numbers.\n1. 2 + 2 = 4.\n</think>\n\nThe answer is \\boxed{4}.", 24, "stop");
  }
  sendJson(404, { error: { message: "not found" } });
});

server.listen(port, "127.0.0.1", () => console.log(`mock model listening on http://127.0.0.1:${port}/v1`));
