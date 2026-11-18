"""Thinking budget for maths answers: think short by default, extend only when the reasoning has not converged, and
never return nothing: when the budget runs out inside the think block, close it and make the model give its best final
answer from what it has reasoned so far ("land the answer").

Measured on Core-1 mini (opencores-core/ROUND4.md, step 1): on MATH-500 with thinking on, answers that finish are
almost all right; the loss is answers cut at the budget with no answer at all. Landing turns most of those into answers.

Policy (all numbers are tokens of the model's completion):
  1. Generate up to `first` tokens (thinking on). Finished (think block closed and answer ended): return it.
  2. Not finished. If `extend_to` > `first` and the reasoning has NOT converged (no candidate final answer written in
     the reasoning yet), continue the same generation up to `extend_to` tokens. Finished: return it.
  3. Still not finished: land. Keep the reasoning so far, append LAND (which closes the think block) and let the
     model write the final answer, at most `land_tokens` more tokens.
  A reasoning that has converged at `first` is landed at once (step 3) instead of extended.

Model access: any object with `complete(prompt, max_tokens) -> (text, completion_tokens, finished)` on a RAW prompt
(no chat template applied by the server): llama-server's and vLLM's /v1/completions both do this; RawClient below
wraps them. The prompt is rendered with the base model chat template (`render_chat`), the family of every Core-1 model.
Greedy decoding is assumed (temperature 0), which is what the app uses for answers.

Wiring (done 17 Nov): lib/server/agent.ts runs `python3 -m learn --json answer budget` (learn/cli.py budget_cmd)
for a message that answer.looks_like_math() calls a maths problem, with the app's setting (MODES below: a fixed
budget with landing, plan-first); the app shows result.answer and, if result.landed, a note that the reasoning
reached its limit. See docs/MATHS-REASONING.md."""
import json
import re
import time
import urllib.request
from dataclasses import dataclass, field

LAND = ("\n\nI have reached my thinking budget, so I stop here and give my final answer based on the reasoning so far."
        "\n</think>\n\n")
DEFAULT_FIRST = 4096
DEFAULT_EXTEND_TO = 8192
DEFAULT_LAND_TOKENS = 400


def render_chat(messages, think=True):
    """The base model chat template for a plain text conversation, ending at the start of the assistant turn with the
    think block open (thinking on) or closed empty (thinking off)."""
    out = []
    for m in messages:
        out.append(f"<|im_start|>{m['role']}\n{m['content']}<|im_end|>\n")
    out.append("<|im_start|>assistant\n" + ("<think>\n" if think else "<think>\n\n</think>\n\n"))
    return "".join(out)


_BOX = re.compile(r"\\boxed\s*\{")
_SAYS = re.compile(r"(?:final answer|the answer is|answer\s*:)\s*\**\s*([^\n]{1,80})", re.I)


def candidate(reasoning):
    """The latest final-answer candidate the reasoning has written (a \\boxed{} or 'the answer is ...'), else None."""
    if not reasoning:
        return None
    i = reasoning.rfind("\\boxed")
    if i >= 0:
        m = _BOX.match(reasoning, i)
        if m:
            depth, j = 1, m.end()
            while j < len(reasoning) and depth:
                depth += {"{": 1, "}": -1}.get(reasoning[j], 0)
                j += 1
            if depth == 0:
                return reasoning[m.end(): j - 1].strip() or None
    hits = _SAYS.findall(reasoning)
    return hits[-1].strip().rstrip(".") if hits else None


@dataclass
class Result:
    answer: str                 # the text shown to the user (after the think block)
    reasoning: str              # the think block's content
    tokens: int                 # completion tokens spent in total (reasoning, answer, landing)
    landed: bool = False        # True when the answer was forced at the budget
    extended: bool = False      # True when the budget was extended past `first`
    seconds: float = 0.0
    steps: list = field(default_factory=list)
    raw: str = ""               # when landed with LAND: the generated reasoning before LAND, exactly (to continue it)
    reasoning_tokens: int = 0   # when landed with LAND: tokens of that reasoning (tokens minus the landing step)

    def to_dict(self):
        return {"answer": self.answer, "reasoning": self.reasoning, "tokens": self.tokens, "landed": self.landed,
                "extended": self.extended, "seconds": round(self.seconds, 3), "steps": self.steps}


def _split(text):
    if "</think>" in text:
        r, a = text.split("</think>", 1)
        return r.replace("<think>", "").strip(), a.strip()
    return text.replace("<think>", "").strip(), None


def answer_with_budget(model, messages, first=DEFAULT_FIRST, extend_to=DEFAULT_EXTEND_TO, land_tokens=DEFAULT_LAND_TOKENS):
    t0 = time.time()
    prompt = render_chat(messages, think=True)
    text, n, finished = model.complete(prompt, first)
    used, steps, extended = n, [("think", n)], False
    if finished:
        r, a = _split(text)
        return Result(a if a is not None else text, r, used, steps=steps, seconds=time.time() - t0)
    reasoning_so_far, _ = _split(text)
    if "</think>" not in text and extend_to > first and candidate(reasoning_so_far) is None:
        more, n2, finished = model.complete(prompt + text, extend_to - first)
        text, used, extended = text + more, used + n2, True
        steps.append(("extend", n2))
        if finished:
            r, a = _split(text)
            return Result(a if a is not None else text, r, used, extended=True, steps=steps, seconds=time.time() - t0)
    if "</think>" in text:  # the reasoning ended but the answer was cut: let the answer finish
        tail, n3, _ = model.complete(prompt + text, land_tokens)
        r, a = _split(text + tail)
        steps.append(("finish_answer", n3))
        return Result(a or "", r, used + n3, landed=True, extended=extended, steps=steps, seconds=time.time() - t0)
    tail, n3, _ = model.complete(prompt + text + LAND, land_tokens)
    steps.append(("land", n3))
    r, _ = _split(text)
    return Result(tail.replace("<|im_end|>", "").strip(), r, used + n3, landed=True, extended=extended, steps=steps,
                  seconds=time.time() - t0, raw=text, reasoning_tokens=used)


def continue_budget(model, messages, text, used, extend_to, land_tokens=DEFAULT_LAND_TOKENS):
    """Continues a reasoning that was landed at its budget ("Keep thinking" in the app): the same prompt and the same
    generated reasoning `text` (`used` tokens, Result.raw / reasoning_tokens), generated on up to `extend_to` tokens in
    all, then finished or landed again exactly as answer_with_budget does. Result.tokens counts the whole reasoning."""
    t0 = time.time()
    prompt = render_chat(messages, think=True)
    more, n2, finished = model.complete(prompt + text, max(1, extend_to - used))
    text, used = text + more, used + n2
    steps = [("resume", used - n2), ("extend", n2)]
    if finished:
        r, a = _split(text)
        return Result(a if a is not None else text, r, used, extended=True, steps=steps, seconds=time.time() - t0)
    if "</think>" in text:
        tail, n3, _ = model.complete(prompt + text, land_tokens)
        r, a = _split(text + tail)
        steps.append(("finish_answer", n3))
        return Result(a or "", r, used + n3, landed=True, extended=True, steps=steps, seconds=time.time() - t0)
    tail, n3, _ = model.complete(prompt + text + LAND, land_tokens)
    steps.append(("land", n3))
    r, _ = _split(text)
    return Result(tail.replace("<|im_end|>", "").strip(), r, used + n3, landed=True, extended=True, steps=steps,
                  seconds=time.time() - t0, raw=text, reasoning_tokens=used)


class RawClient:
    """complete() over an OpenAI-compatible /v1/completions endpoint on this machine (llama-server or vLLM), greedy."""

    def __init__(self, base_url, model="core", timeout=1800, stream=False):
        host = re.sub(r"^https?://", "", base_url).split("/")[0].rsplit(":", 1)[0].strip("[]")
        if host not in ("127.0.0.1", "localhost", "::1"):
            raise ValueError(f"refusing a non-local model endpoint: {host}")
        self.base_url, self.model, self.timeout, self.stream = base_url.rstrip("/"), model, timeout, stream
        self._opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def count(self, prompt):
        """Tokens of a raw prompt (llama-server's /tokenize); about 2 characters per token when that fails."""
        root = re.sub(r"/v1$", "", self.base_url)
        try:
            req = urllib.request.Request(root + "/tokenize", data=json.dumps({"content": prompt}).encode(),
                                         headers={"content-type": "application/json"}, method="POST")
            with self._opener.open(req, timeout=60) as r:
                return len(json.loads(r.read().decode())["tokens"])
        except Exception:
            return len(prompt) // 2 + 1

    def n_ctx(self):
        """The context per request of the running llama-server (/props), or None."""
        root = re.sub(r"/v1$", "", self.base_url)
        try:
            with self._opener.open(root + "/props", timeout=30) as r:
                return int(json.loads(r.read().decode())["default_generation_settings"]["n_ctx"])
        except Exception:
            return None

    def complete(self, prompt, max_tokens):
        body = {"model": self.model, "prompt": prompt, "max_tokens": int(max_tokens), "temperature": 0,
                "top_k": 1, "stream": self.stream, **({"stream_options": {"include_usage": True}} if self.stream else {})}
        req = urllib.request.Request(self.base_url + "/completions", data=json.dumps(body).encode(),
                                     headers={"content-type": "application/json"}, method="POST")
        if self.stream:
            return self._complete_streamed(req)
        with self._opener.open(req, timeout=self.timeout) as r:
            data = json.loads(r.read().decode())
        c = data["choices"][0]
        text = (c.get("text") or "").replace("<|im_end|>", "")
        n = (data.get("usage") or {}).get("completion_tokens") or 0
        return text, n, c.get("finish_reason") != "length"

    def _complete_streamed(self, req):
        """The same over a streamed response (the app's choice): data arrives while the model writes, so a long
        generation is never cut by the read timeout. When this process is killed (the app's Stop button) the
        connection closes and llama-server cancels the task ("stop: cancel task", measured on b12359 within
        0.2 s, streamed or not)."""
        text, n, finish, pieces = [], 0, None, 0
        with self._opener.open(req, timeout=self.timeout) as r:
            for raw in r:
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                try:
                    chunk = json.loads(data)
                except json.JSONDecodeError:
                    continue
                for c in chunk.get("choices") or []:
                    if c.get("text"):
                        text.append(c["text"])
                        pieces += 1
                    finish = c.get("finish_reason") or finish
                n = ((chunk.get("usage") or {}).get("completion_tokens") or
                     (chunk.get("timings") or {}).get("predicted_n") or n)
        return "".join(text).replace("<|im_end|>", ""), n or pieces, finish != "length"


# ---- The app's maths setting (lib/server/agent.ts via `python3 -m learn --json answer budget`) ----------------------
# The plan-first system message measured in ROUND4.md step 1 (opencores-core/train/r4_common.sh PLAN_SYS).
PLAN_FIRST = ("Before you solve the problem, write a brief plan of two to four short lines. Then carry out the plan in "
              "concise numbered steps, check the result once, and give the final answer.")
# Fixed budget + land (ROUND4.md: plan-first + land on MATH-500 with thinking .758 at 8,192 and .634 at 4,096; the
# early-land policy was worse than a fixed budget, so extend_to == first: no extension step).
MODES = {"extended": 8192, "long": 16384, "fast": 4096}
# The next budget offered by "Keep thinking" after a landed answer (none after long).
NEXT = {"fast": 8192, "extended": 16384}
LAND_RESERVE = 64  # tokens kept free for LAND itself (about 25) and rounding


def with_plan_first(messages):
    """The messages with PLAN_FIRST added to the system message (or as one, when there is none)."""
    msgs = [dict(m) for m in messages]
    if msgs and msgs[0].get("role") == "system":
        msgs[0]["content"] = f"{msgs[0]['content']}\n\n{PLAN_FIRST}"
    else:
        msgs.insert(0, {"role": "system", "content": PLAN_FIRST})
    return msgs


def fit_context(messages, count, ctx, first, land_tokens=DEFAULT_LAND_TOKENS):
    """Makes prompt + reasoning budget + landing fit in the context window `ctx` (tokens per request):
    drops the oldest messages between the system message and the last user message, then, if needed, lowers the
    budget (never below 1,024). count(prompt) -> tokens. Returns (messages, first, prompt_tokens, dropped)."""
    msgs, dropped = list(messages), 0
    while True:
        n = count(render_chat(msgs, think=True))
        room = ctx - n - land_tokens - LAND_RESERVE
        if room >= first:
            return msgs, first, n, dropped
        lo = 1 if msgs and msgs[0].get("role") == "system" else 0
        if len(msgs) - lo <= 1:
            return msgs, max(1024, room), n, dropped
        msgs.pop(lo)
        dropped += 1
