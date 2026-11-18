"""Check before answering: spend a little compute at answer time on a check the model did not write.

Two checks, used by the app (`python3 -m learn --json answer code|math`, called from lib/server/agent.ts) and
by the measurement harness (opencores-core/train/rsi_eval.py), which imports these same functions so that
what is measured is what ships.

  check_code   The model's answer contains a Python function. Tests are derived ONLY from the request: doctest
               examples (">>> f(1)" followed by the expected value), call examples written as "f(x) == y",
               "f(x) -> y", "f(x) ➞ y", and assert lines the request itself contains; also several inline
               examples per line and examples in words ("f(2) should return 4; f(3) -> 9", "debe devolver",
               "for input X the output is Y", "Input: X / Output: Y"), kept only when they parse to a literal
               call and a literal value and do not read as a bug report, question or condition. The code runs in the
               learning engine's sandbox (sandbox.Runner: no network, no files outside a temp folder). If an
               example fails, the model gets the real failure (which example, what it returned, the error)
               and repairs, up to `repairs` rounds. The first version that passes every example is returned.
               If none does, the version that passed most examples is returned (the original on ties) and the
               result says plainly that the code did not pass the request's own examples.
               Without examples, the code is only loaded (syntax, missing names, failing imports of the
               standard library); a load failure is repaired the same way.
  check_math   Self-consistency with a computed vote. The normal (greedy) answer is the first vote. The model
               then writes a short program that computes the answer; it runs in the sandbox and its printed
               result is the second vote. If the two agree, stop (early exit). Otherwise sample more short
               solutions (T 0.7) until one answer has a majority of `k` votes or the samples run out; ties go
               to the greedy answer. The chosen answer is the text of a sample that reached the majority.

Model access: any object with chat(messages, n, temperature, top_p, max_tokens, seed, think) -> [text]
(model.OpenAIClient). A `chat_full` method returning [(text, completion_tokens)] is used when present, to
count tokens. Nothing here writes files outside the sandbox's temp folders.

Safety: model-written code runs only through sandbox.Runner. Tests derived from the request are parsed with
ast and only kept when they are an assert, or a call to a function the answer defines compared with a
Python literal; nothing from the request is ever executed outside the sandbox."""
import ast
import collections
import re
import sys
import time

from .prompts import REPAIR
from .scorers import extract_answer, last_boxed, math_equal, parse_number
from .textutil import code_blocks, first_code, strip_toplevel_tests

PROGRAM = ("Write a short Python program that computes the answer to this problem and prints only the final answer "
           "(a number, or an exact fraction like 3/4). Use exact arithmetic (integers or fractions.Fraction) where it "
           "matters. Answer with only the code in one python code block.\n\n{q}")
LOAD_ONLY = "The code was loaded (not called): it must at least run without errors."

# ---------------------------------------------------------------- metering


class Meter:
    """Wraps a model client and counts calls, completion tokens and seconds spent waiting for the model."""

    def __init__(self, inner):
        self.inner = inner
        self.calls = 0
        self.tokens = 0
        self.model_seconds = 0.0

    def chat(self, messages, n=1, temperature=0.0, top_p=1.0, max_tokens=512, seed=0, think=False):
        t0 = time.monotonic()
        if hasattr(self.inner, "chat_full"):
            out = self.inner.chat_full(messages, n, temperature, top_p, max_tokens, seed, think)
            texts = [t for t, _ in out]
            self.tokens += sum(int(k or 0) for _, k in out)
        else:
            texts = self.inner.chat(messages, n, temperature, top_p, max_tokens, seed, think)
            self.tokens += sum(len(t) // 4 for t in texts)
        self.calls += n
        self.model_seconds += time.monotonic() - t0
        return texts


# ---------------------------------------------------------------- tests from the request

_ARROW = re.compile(r"(?<![\w.])([A-Za-z_]\w*\s*\(.*\))\s*(?:==|➞|=>|->|→|should\s+return|returns?|gives|is)\s*(.+)$")


def _literal(src):
    src = src.strip().rstrip(".;,").strip()
    if src.startswith("`") and src.endswith("`"):
        src = src.strip("`")
    try:
        node = ast.parse(src, mode="eval").body
        ast.literal_eval(node)
        return src
    except (SyntaxError, ValueError, TypeError, MemoryError, RecursionError):
        return None


def _call_of(src, names):
    """src if it parses as a call to one of `names` whose arguments are literals (or nested such calls)."""
    src = src.strip().strip("`").strip()
    try:
        node = ast.parse(src, mode="eval").body
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return None
    if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in names):
        return None

    def ok(n):
        if isinstance(n, ast.Call):
            return isinstance(n.func, ast.Name) and n.func.id in names and all(ok(a) for a in n.args) and \
                all(ok(k.value) for k in n.keywords)
        try:
            ast.literal_eval(n)
            return True
        except (ValueError, TypeError, SyntaxError, MemoryError, RecursionError):
            return False

    return src if all(ok(a) for a in node.args) and all(ok(k.value) for k in node.keywords) else None


def defined_functions(code):
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return set()
    out = {n.name for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))}
    for n in tree.body:  # methods are not called directly by examples; classes are
        if isinstance(n, ast.ClassDef):
            out.add(n.name)
    return out


def derive_tests(task, code):
    """Checks taken from the request only. Returns a list of (kind, call_src, expected_src) with kind "eq"
    (call == expected) or ("assert", src, None)."""
    names = defined_functions(code)
    if not names:
        return []
    out, seen = [], set()

    def add(t):
        key = (t[0], re.sub(r"\s+", "", t[1]), re.sub(r"\s+", "", t[2] or ""))
        if key not in seen:
            seen.add(key)
            out.append(t)

    lines = (task or "").split("\n")
    # 1. doctest: ">>> call" then the expected value on the next non-empty line(s) up to a blank or the next >>>
    for i, line in enumerate(lines):
        m = re.match(r"\s*>>>\s?(.*)$", line)
        if not m:
            continue
        call = _call_of(m.group(1), names)
        if not call:
            continue
        exp = []
        for nxt in lines[i + 1:]:
            if not nxt.strip() or re.match(r"\s*(>>>|\.\.\.)", nxt):
                break
            exp.append(nxt.strip())
        val = next((v for j in range(1, len(exp) + 1) for v in [_literal(" ".join(exp[:j]))] if v is not None), None)
        if val is not None:
            add(("eq", call, val))
    # 2. assert lines in the request
    for line in lines:
        s = line.strip().strip("`").strip()
        if not s.startswith("assert "):
            continue
        try:
            node = ast.parse(s).body[0]
        except (SyntaxError, ValueError, IndexError, MemoryError, RecursionError):
            continue
        if not isinstance(node, ast.Assert):
            continue
        called = {n.func.id for n in ast.walk(node) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)}
        if called & names:
            t = node.test
            if isinstance(t, ast.Compare) and len(t.ops) == 1 and isinstance(t.ops[0], ast.Eq):
                add(("eq", ast.get_source_segment(s, t.left), ast.get_source_segment(s, t.comparators[0])))
            else:
                add(("assert", s, None))
    # 3. "f(x) == y", "f(x) -> y", "f(x) ➞ y" written in prose or a docstring: one example filling the
    # rest of a line (the measured behaviour; unchanged).
    done = set()
    for i, line in enumerate(lines):
        s = line.strip().lstrip("-*#>").strip()
        if s.startswith("assert ") or s.startswith(">>>"):
            continue
        m = _ARROW.search(s)
        if not m:
            continue
        call = _call_of(m.group(1), names)
        val = _literal(m.group(2)) if call else None
        if call and val is not None:
            add(("eq", call, val))
            done.add(i)
    # 4. and 5. Examples written inline, several per line or in words ("f(2) should return 4; f(3) -> 9",
    # "debe devolver", "for input X the output is Y", "Input: X / Output: Y"). Only on lines step 3 did not
    # use, so a line it understood is never read a second, different way.
    for t in _inline_examples(lines, done, names, code):
        add(t)
    return out[:30]


# ---------------------------------------------------------------- inline examples (steps 4 and 5)
#
# Conservative by construction: an example is kept only when the call parses as a call to a function the
# answer defines with literal arguments, and the expected value parses as a Python literal that ends where
# a clause ends. Anything that reads like a bug report, a question or a condition is dropped. Nothing is
# guessed: a sentence that does not parse this way gives no test.

# A single "=" is deliberately not a connector: requests use it to define things ("tri(1) = 3" defines a
# sequence whose function returns a list), so it would invent tests.
_CONNECTOR = re.compile(
    r"\s*(?:==|=>|-->|->|→|➞|⇒"
    r"|(?:(?:should|must|will|would|has\s+to)\s+(?:return|give|output|yield|produce|be|equal)"
    r"|returns?|gives|yields|outputs|produces|evaluates\s+to|equals|is\s+equal\s+to|is"
    r"|(?:debe|deber[ií]a|tiene\s+que|tendr[ií]a\s+que)\s+(?:devolver|retornar|regresar|dar|ser)"
    r"|devuelve|retorna|regresa|da|es\s+igual\s+a|es)\b)\s*:?\s*", re.I)
# Where an expected value may end: end of line, ; or , or a full stop, a closing parenthesis, "and"/"y",
# an opening parenthesis (a comment), or "for"/"since"/"because".
_VALUE_END = re.compile(r"\s*(?:$|[;,#]|\.(?:\s|$)|\)(?:\s|$|[.;,])|\s(?:and|y|e)\b|\s\(|\s(?:for|para|since|because|porque|as|como)\b)")
# Words that turn a sentence into a bug report, a negation, a question or a condition.
_DOUBT = re.compile(
    r"¿|\?|\b(?:but|however|instead|currently|actually|wrong(?:ly)?|incorrect(?:ly)?|bugs?|buggy|broken|errors?|"
    r"fails?|failing|not|never|n't|why|does|did|whether|if|unless|pero|sin\s+embargo|en\s+cambio|en\s+lugar|"
    r"actualmente|incorrect[oa]s?|mal|err[oó]neo|errores|error|falla|fallan|nunca|no|por\s+qu[eé]|si)\b", re.I)
_STRINGS = re.compile(r"'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"")
_SENTENCE_END = re.compile(r"[.!?;:](?:\s|$)")
_CODE_LINE = re.compile(r"^(?:if|elif|else|while|for\s+\w+\s+in|return|print|def|class|lambda|yield|with|try|except|"
                        r"import|from)\b|^[\w.\[\]]+\s*=[^=]")
_IN = re.compile(r"\b(?:input|entrada)\b(?:\s+(?:is|es))?\s*[:=]?\s*", re.I)
_OUT = re.compile(
    r"\s*[,;.]?\s*(?:(?:->|→|=>|➞)\s*)?(?:(?:then|entonces|it)\s+)?(?:(?:the|la|el)\s+)?(?:expected\s+)?"
    r"(?P<noun>output|result|answer|salida|resultado|respuesta)(?:\s+esperad[oa])?\b\s*"
    r"(?P<verb>(?:is|should\s+be|must\s+be|will\s+be|es|debe\s+ser|deber[ií]a\s+ser|ser[aá])\b)?\s*(?P<colon>[:=])?\s*"
    r"|\s*[,;]?\s*(?P<arrow>->|→|=>|➞)\s*"
    r"|\s*[,;]?\s*(?:(?:it|the\s+function|la\s+funci[oó]n)\s+)?(?P<ret>(?:should|must)\s+return|returns|"
    r"debe\s+devolver|deber[ií]a\s+devolver|devuelve|retorna|debe\s+retornar)\b\s*:?\s*", re.I)
_IO_FIRST = re.compile(r"^\s*(?:[-*>]\s*)?(?:input|entrada)\s*:", re.I)
_IO_SECOND = re.compile(r"^\s*(?:[-*>]\s*)?(?:expected\s+)?(?:output|salida|resultado)(?:\s+esperad[oa])?\s*:", re.I)


def _value_at(s, i):
    """(source, end) of the shortest Python literal that starts at s[i] and ends where a clause can end."""
    rest = s[i:i + 400]
    for j in range(1, len(rest) + 1):
        if _VALUE_END.match(rest, j):
            src = _literal(rest[:j])
            if src is not None:
                return src, i + j
    return None, i


def _close_paren(s, i):
    """Index just past the parenthesis that closes the one at s[i], skipping string literals; -1 if none."""
    depth, q, k = 0, None, i
    while k < len(s):
        ch = s[k]
        if q:
            if ch == "\\":
                k += 1
            elif ch == q:
                q = None
        elif ch in "'\"":
            q = ch
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
            if depth == 0:
                return k + 1
        k += 1
    return -1


def _doubtful(before, after):
    """True when the words around an example make it something other than a statement of fact."""
    before = before[_last_sentence_start(before):]
    m = _SENTENCE_END.search(after)
    after = after[:m.end()] if m else after
    return bool(_DOUBT.search(_STRINGS.sub("''", before + " " + after)))


def _last_sentence_start(text):
    ends = list(_SENTENCE_END.finditer(text))
    return ends[-1].end() if ends else 0


def _functions(code):
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return {}
    return {n.name: n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))}


def _arity_ok(fn, call_src):
    """The call binds to the function's parameters: no missing required argument, none too many."""
    call = ast.parse(call_src, mode="eval").body
    a = fn.args
    pos = [x.arg for x in a.posonlyargs + a.args]
    kwonly = [x.arg for x in a.kwonlyargs]
    if any(isinstance(x, ast.Starred) for x in call.args) or any(k.arg is None for k in call.keywords):
        return False
    n = len(call.args)
    if n > len(pos) and not a.vararg:
        return False
    kws = [k.arg for k in call.keywords]
    named = pos[len(a.posonlyargs):] + kwonly
    if any(k not in named and not a.kwarg for k in kws) or any(k in pos[:n] for k in kws):
        return False
    given = set(pos[:n]) | set(kws)
    required = pos[:len(pos) - len(a.defaults)] + [x.arg for x, d in zip(a.kwonlyargs, a.kw_defaults) if d is None]
    return all(r in given for r in required)


def _inline_examples(lines, skip, names, code):
    out = []
    funcs = _functions(code)
    # 4. "<call> <connector> <value>", anywhere in a line, as many times as it occurs.
    call_start = re.compile(r"(?<![\w.])(" + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")\s*\(")
    for i, line in enumerate(lines):
        if i in skip:
            continue
        s = re.sub(r"`([^`\n]*)`", r"\1", line.strip().lstrip("-*#>").strip())
        if not s or s.startswith(("assert ", ">>>", "...")) or _CODE_LINE.match(s):
            continue
        for m in call_start.finditer(s):
            end = _close_paren(s, m.end() - 1)
            if end < 0:
                continue
            call = _call_of(s[m.start():end], names)
            c = _CONNECTOR.match(s, end) if call else None
            if not c or c.end() >= len(s):
                continue
            val, vend = _value_at(s, c.end())
            if val is None or _doubtful(s[:m.start()], s[vend:]):
                continue
            out.append(("eq", call, val))
    # 5. "for input X the output is Y", "Input: X / Output: Y": only when it is clear which function is meant
    # (the request names exactly one function the answer defines, or the answer defines exactly one), and the
    # input binds to that function's parameters.
    public = [n for n in funcs if not n.startswith("_")]
    task = "\n".join(lines)
    named = [n for n in public if re.search(r"(?<![\w.])" + re.escape(n) + r"\s*\(", task)]
    target = named[0] if len(named) == 1 else public[0] if len(public) == 1 else None
    if target is None:
        return out
    joined, k = [], 0
    while k < len(lines):  # "Input: X" and "Output: Y" on consecutive lines read as one sentence
        line = lines[k]
        nxt = next((j for j in range(k + 1, min(k + 3, len(lines))) if lines[j].strip()), None)
        if _IO_FIRST.match(line) and nxt is not None and _IO_SECOND.match(lines[nxt]):
            joined.append((k, line.strip() + " " + lines[nxt].strip()))
            k = nxt + 1
        else:
            joined.append((k, line))
            k += 1
    for i, line in joined:
        if i in skip:
            continue
        s = re.sub(r"`([^`\n]*)`", r"\1", line.strip().lstrip("-*#>").strip())
        if not s or _CODE_LINE.match(s):
            continue
        for m in _IN.finditer(s):
            for o in _OUT.finditer(s, m.end()):
                if o.group("noun") and not (o.group("verb") or o.group("colon")):
                    continue
                arg = s[m.end():o.start()].strip().rstrip(",;")
                if not arg or len(arg) > 300:
                    continue
                call = _call_of(f"{target}({arg})", {target})
                if not call or not _arity_ok(funcs[target], call):
                    continue
                val, vend = _value_at(s, o.end())
                if val is not None and not _doubtful(s[:m.start()], s[vend:]):
                    out.append(("eq", call, val))
                break  # the first output marker after an input closes it, used or not
    return out


# ---------------------------------------------------------------- running a candidate

_HARNESS = r'''
import json as _j, math as _m
def _eq(a, b):
    if isinstance(a, float) or isinstance(b, float):
        try:
            return _m.isclose(float(a), float(b), rel_tol=1e-6, abs_tol=1e-9)
        except (TypeError, ValueError):
            return False
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)) and type(a) == type(b) and len(a) == len(b):
        return all(_eq(x, y) for x, y in zip(a, b))
    return a == b
_out = []
for _kind, _a, _b in _j.loads(%r):
    try:
        if _kind == "eq":
            _got = eval(_a)
            _want = eval(_b)
            _out.append([True, ""] if _eq(_got, _want) else [False, "%%s returned %%s, expected %%s" %% (_a, repr(_got)[:300], _b[:300])])
        else:
            exec(_a)
            _out.append([True, ""])
    except BaseException as _e:
        _out.append([False, "%%s: %%s: %%s" %% (_a if _kind == "eq" else _a[:300], type(_e).__name__, str(_e)[:300])])
print("@@RESULT" + _j.dumps(_out))
'''


def _stdlib_only(code):
    """False when the code imports a module outside the standard library (the sandbox has no site-packages,
    so such code cannot be checked here)."""
    std = getattr(sys, "stdlib_module_names", None)
    if std is None:
        return True
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return True  # a syntax error is something the check should report
    for n in ast.walk(tree):
        mods = [a.name for a in n.names] if isinstance(n, ast.Import) else \
            [n.module] if isinstance(n, ast.ImportFrom) and n.module and not n.level else []
        if any(m.split(".")[0] not in std for m in mods):
            return False
    return True


def runnable(code):
    """A function answer the check can load without side effects: at least one def, and at top level only
    imports, defs, classes, assignments and docstrings (after the answer's own tests and prints are dropped)."""
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return bool(re.search(r"^\s*def\s+\w+\s*\(", code or "", re.M))  # a broken function: worth repairing
    allowed = (ast.Import, ast.ImportFrom, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Assign,
               ast.AnnAssign)
    if not any(isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) for n in tree.body):
        return False
    return all(isinstance(n, allowed) or (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))
               for n in tree.body)


def run_tests(code, tests, runner, timeout=10):
    """Returns (passed, total, failures as text). total 0 means the code was only loaded."""
    import json
    prog = code + "\n\n" + (_HARNESS % json.dumps([list(t) for t in tests]) if tests else "print('@@RESULT[]')\n")
    ok, out = runner.run(prog, timeout)
    if "@@RESULT" in out:
        res = json.loads(out.rsplit("@@RESULT", 1)[1].strip().split("\n")[0])
        fails = [msg for good, msg in res if not good]
        return len(res) - len(fails), len(res), "\n".join(fails[:6])
    log = out.strip()[-1200:] or ("timed out" if not ok else "no output")
    if "timeout" in log and not ok:
        log += "\n(the run did not finish in time: is there an infinite loop?)"
    return 0, len(tests), log


def check_code(task, answer, client, runner, repairs=2, max_tokens=1500, seed=0):
    """Returns a dict: status ("passed", "fixed", "failed", "loaded", "not_checked"), code (the code to show),
    answer (the answer text with that code), tests (how many examples), attempts, note, and costs."""
    t0 = time.monotonic()
    m = Meter(client)
    code0 = first_code(answer) if code_blocks(answer) else ""
    res = {"status": "not_checked", "code": code0, "answer": answer, "tests": 0, "attempts": 0, "repairs": 0}
    if not code0 or not runnable(strip_toplevel_tests(code0)):
        res["note"] = "no runnable function in the answer"
        return _cost(res, m, t0)
    if not _stdlib_only(code0):
        res["note"] = "the code uses packages outside the standard library; the sandbox cannot run it"
        return _cost(res, m, t0)
    tests = derive_tests(task, code0)
    res["tests"] = len(tests)
    best = None
    code, history = code0, []
    for attempt in range(repairs + 1):
        passed, total, log = run_tests(strip_toplevel_tests(code), tests, runner)
        history.append({"code": code, "passed": passed, "total": total, "log": log[-600:]})
        res["attempts"] = attempt + 1
        good = (total > 0 and passed == total) or (total == 0 and not log)
        if best is None or passed > best[0]:
            best = (passed, code)
        if good:
            res["status"] = ("passed" if total else "loaded") if attempt == 0 else "fixed"
            res["code"] = code
            break
        if attempt == repairs:
            break
        what = log if total else log + "\n" + LOAD_ONLY
        fix = m.chat([{"role": "user", "content": REPAIR.format(task=task, code=code, log=what[-1500:])}], 1,
                     0.0 if attempt == 0 else 0.7, 0.95, max_tokens, seed + 17 + attempt)[0]
        new = first_code(fix)
        if not new.strip() or new.strip() == code.strip():
            continue
        code = new
        res["repairs"] += 1
    if res["status"] in ("not_checked",):
        res["status"] = "failed"
        res["code"] = best[1] if best and tests else code0
        res["failures"] = history[-1]["log"]
    if res["code"] != code0:
        res["answer"] = replace_code(answer, code0, res["code"])
    res["note"] = note_for(res)
    res["history"] = history
    return _cost(res, m, t0)


def replace_code(answer, old, new):
    """The answer text with the code block that held `old` replaced by `new`."""
    for b in re.finditer(r"```(?:python|py)?\s*\n(.*?)```", answer, re.S):
        if b.group(1).strip() == old.strip():
            return answer[:b.start()] + "```python\n" + new.strip() + "\n```" + answer[b.end():]
    return answer + "\n\n```python\n" + new.strip() + "\n```"


def note_for(r):
    n = r["tests"]
    ex = f"{n} example{'s' if n != 1 else ''} from your request"
    if r["status"] == "passed":
        return f"Checked: the code passes the {ex}."
    if r["status"] == "fixed":
        return f"Checked: the first version failed the {ex}; it was corrected and now passes them." if n else \
            "Checked: the first version did not run; it was corrected and now loads without errors."
    if r["status"] == "loaded":
        return "Checked only that the code loads without errors: your request has no examples to test it with."
    if r["status"] == "failed":
        return (f"Not verified: the code does not pass the {ex}, also after {r['repairs']} attempt(s) to fix it."
                if n else "Not verified: the code does not load without errors.")
    return ""


def _cost(res, m, t0):
    res.update(model_calls=m.calls, extra_tokens=m.tokens, seconds=round(time.monotonic() - t0, 3),
               model_seconds=round(m.model_seconds, 3))
    return res


# ---------------------------------------------------------------- maths

def final_answer(text, style="auto"):
    """The final answer of a maths reply: the 'Answer:' line, else the last \\boxed{}."""
    if style == "boxed":
        return last_boxed(text or "") or extract_answer(text)
    return extract_answer(text)


def same(a, b):
    if a is None or b is None:
        return False
    return math_equal(a, b) or math_equal(b, a)


def _program_value(out):
    lines = [x.strip() for x in (out or "").strip().split("\n") if x.strip()]
    if not lines:
        return None
    v = lines[-1]
    if len(v) > 60 or parse_number(v) is None:
        return None
    return v


def is_numeric(ans):
    """An answer that is a plain number or fraction (the program vote is only used for these)."""
    if ans is None:
        return False
    s = re.sub(r"\\(?:d|t)?frac\{(-?\d+)\}\{(\d+)\}", r"\1/\2", str(ans)).replace(",", "").replace("$", "").strip()
    return bool(re.fullmatch(r"-?\d+(\.\d+)?(/\d+)?", s))


def check_math(question, answer, client, runner, sample_prompt=None, k=5, program=True, style="auto",
               max_tokens=1024, seed=0, temperature=0.7):
    """answer: the model's normal (greedy) reply. sample_prompt: the user message that produced it (samples
    use the same message). Returns a dict: answer (text to show), value, changed, votes, status, costs."""
    t0 = time.monotonic()
    m = Meter(client)
    prompt = sample_prompt or question
    a0 = final_answer(answer, style)
    res = {"answer": answer, "value": a0, "changed": False, "votes": [], "status": "no_answer" if a0 is None else "agreed"}
    texts = [answer]
    votes = [("greedy", a0)]
    if program and (a0 is None or is_numeric(a0)):
        code = first_code(m.chat([{"role": "user", "content": PROGRAM.format(q=question)}], 1, 0.0, 1.0, 600, seed + 1)[0])
        ok, out = runner.run(code, 10) if code.strip() else (False, "")
        pv = _program_value(out) if ok else None
        votes.append(("program", pv))
        res["program"] = {"value": pv, "ok": ok}
        if a0 is not None and same(pv, a0):
            res["votes"] = votes
            return _cost(res, m, t0)
    need = k // 2 + 1
    i = 0
    while i < k - 1:
        txt = m.chat([{"role": "user", "content": prompt}], 1, temperature, 0.95, max_tokens, seed + 100 + i)[0]
        i += 1
        texts.append(txt)
        votes.append((f"sample{i}", final_answer(txt, style)))
        groups = _groups(votes)
        if groups and groups[0][1] >= need:
            break
        if not program and i == 1 and same(votes[1][1], a0):
            break  # early exit without a program: the first sample agrees with the greedy answer
    res["votes"] = votes
    groups = _groups(votes)
    if not groups:
        res["status"] = "no_answer"
        return _cost(res, m, t0)
    top = groups[0][1]
    winners = [g for g, c in groups if c == top]
    choice = next((g for g in winners if a0 is not None and same(g, a0)), winners[0])
    res["value"] = choice
    if a0 is not None and same(choice, a0):
        res["status"] = "agreed" if top > 1 else "unsure"
        return _cost(res, m, t0)
    for (src, v), txt in zip([x for x in votes if x[0] != "program"], texts):
        if v is not None and same(v, choice):
            res.update(answer=txt, changed=True, status="changed", source=src)
            break
    else:
        res.update(answer=answer.rstrip() + f"\n\nAnswer: {choice}", changed=True, status="changed", source="program")
    return _cost(res, m, t0)


def _groups(votes):
    """[(value, count)] by count, ties in first-seen order; equivalent answers share a group."""
    groups = []
    for _, v in votes:
        if v is None:
            continue
        for g in groups:
            if same(v, g[0]):
                g[1] += 1
                break
        else:
            groups.append([v, 1])
    return sorted(((g, c) for g, c in groups), key=lambda x: -x[1])


_MATH_WORDS = re.compile(r"\b(how many|how much|calculate|compute|what is|find|total|sum|product|percent|average|"
                         r"ratio|probability|cuánto|cuántos|cuántas|calcula|calcular|total|promedio|porcentaje)\b", re.I)


# Short number questions that the rule above misses because they have one number or no quantity word
# ("Is 21 prime?", "What is the square root of 144?", "17 * 23"). Each pattern names the number it is about,
# so a word like "prime" or "factor" alone ("Amazon Prime", "a key factor") does not trigger.
_NUMBER_QUESTIONS = [
    re.compile(r"\b(?:is|es)\s+-?\d+\s+(?:a\s+|an\s+|un\s+(?:número\s+)?)?(?:prime|primo|perfect square|cuadrado perfecto)\b", re.I),
    re.compile(r"\b(?:prime factori[sz]ation|prime factors|factori[sz]e|factori[sz]ar|factores primos|descomp[oó]n)\b"
               r"[^\d\n]{0,25}-?\d+", re.I),
    re.compile(r"\b(?:gcd|lcm|mcd|mcm|greatest common (?:divisor|factor)|least common multiple|"
               r"m[aá]ximo com[uú]n divisor|m[ií]nimo com[uú]n m[uú]ltiplo)\b[^\n]{0,20}\d+\D{1,10}\d+", re.I),
    re.compile(r"\b(?:is|es)\s+-?\d+\s+divisible\s+(?:by|por|entre)\s+\d+", re.I),
    re.compile(r"\b(?:square root|cube root|ra[ií]z cuadrada|ra[ií]z c[uú]bica|factorial)\s+(?:of|de)\s+\d+", re.I),
    re.compile(r"\b\d+\s+(?:factorial|squared|cubed|al cuadrado|al cubo)\b", re.I),
    re.compile(r"\b(?:divisors|positive divisors|divisores|multiples|m[uú]ltiplos)\s+(?:of|de)\s+\d+", re.I),
]
# Calculus and "show that": only together with a formula (x^3, sin(x), ln, dx, f(x), 2x + 1, n - 1, ...), so
# "integrate these 2 teams" or "the derivative work on season 2" do not count.
_CALCULUS = re.compile(r"\b(?:derivative|differentiate|integral|integrate|antiderivative|derivada|deriva|integra)\b|"
                       r"\b(?:show|prove)\s+that\b|\b(?:demuestra|demostr[aá]|prob[aá])\s+que\b", re.I)
_FORMULA = re.compile(r"[a-z]\s*\^\s*\d|\b(?:sin|cos|tan|ln|log|exp|sqrt)\b|\bd[a-z]\b|\b[a-z]\s*\(\s*[a-z]\s*\)|"
                      r"\d\s*[a-z]\b\s*[-+*/]|\b[a-z]\s*[-+*/]\s*\d|\b[a-z]\s*[-+*/]\s*[a-z]\b")  # case-sensitive: variables are lower case
# An equation or inequality in single-letter variables with a number ("a + b + c = 30", "2x + 3 = 7",
# "x^2 - 5x + 6 = 0"), together with a quantity word or "solve": algebra and counting problems with one number.
_EQUATION = re.compile(r"(?:\b\d*[a-z](?:\^\d+)?\s*[-+*/]\s*[^=\n]{0,40}(?:=|≤|≥|<=|>=)\s*-?\d)", re.I)
_SOLVE = re.compile(r"\b(?:solve|resuelve|resolver|despeja)\b", re.I)
# A message that is only an arithmetic expression, optionally with "what is"/"cuánto es"/"calculate" and "?"/"=".
# '-' alone between two numbers is not enough (ranges, phone numbers): the expression needs another operator.
_BARE_SUM = re.compile(r"\s*(?:what\s+is|what's|calculate|compute|cu[aá]nto\s+es|calcula|calcular)?\s*"
                       r"(?=[\d\s.,()+\-*/×÷^]*[+*/×÷^])\(?\s*-?\d+(?:[.,]\d+)?(?:\s*[-+*/×÷^]\s*\(?\s*-?\d+(?:[.,]\d+)?\s*\)?)+"
                       r"\s*=?\s*\??\s*", re.I)


def looks_like_math(message):
    """Text-only trigger for the maths check and the maths reasoning budget in the app: a short question with at
    least two numbers and a quantity question, or a short number question (_NUMBER_QUESTIONS, a bare arithmetic
    expression), and no request for code, prose or a list."""
    m = message or ""
    if len(m) > 1500 or "```" in m or re.search(r"\b(code|python|function|script|essay|poem|email|letter|"
                                               r"código|función|ensayo|poema|correo|carta)\b", m, re.I):
        return False
    if len(re.findall(r"\d+(?:[.,]\d+)?", m)) >= 2 and bool(_MATH_WORDS.search(m)):
        return True
    if len(m) > 300:
        return False
    if _EQUATION.search(m) and (_MATH_WORDS.search(m) or _SOLVE.search(m)):
        return True
    if _CALCULUS.search(m) and _FORMULA.search(m) and re.search(r"\d", m):
        return True
    return any(p.search(m) for p in _NUMBER_QUESTIONS) or bool(_BARE_SUM.fullmatch(m))
