"""Programmatic scorers for the gate suite and the health set. No LLM judge anywhere.

  code_tests    the answer's code (longest python block) plus `prefix` must pass `tests`      -> 0 or 1
  math_answer   the final answer ("Answer: x" line, else the last \\boxed{}) equals `answer`  -> 0 or 1
  instruction   every listed instruction is followed (strict, IFEval style)                   -> 0 or 1
  test_writing  the answer's tests pass `reference` and fail on each of `buggy`              -> killed share, 0 if the reference fails

The maths and instruction checkers are copied, trimmed, from opencores-core/train/eval3_checks.py (itself a
reimplementation of google-research/instruction_following_eval and of the Hendrycks/Minerva answer
normalisation). Changes: no sympy (string and numeric comparison only), no nltk (sentence and word counts by
regular expressions), no langdetect (language and English-only case checks are not offered; the suite
validator rejects items that use them)."""
import collections
import json
import re

from .textutil import first_code, strip_toplevel_tests

# ---------------------------------------------------------------- numbers and maths (from eval3_checks.py)

_NUM = re.compile(r"-?\d[\d,]*(?:\.\d+)?(?:/\d+)?|-?\.\d+")


def _clean_num_text(s):
    s = s.replace("\\$", "").replace("$", "").replace("\\%", "").replace("%", "")
    s = s.replace("**", "").replace("\\!", "").replace("\\,", "").replace("{,}", ",")
    s = re.sub(r"\\(?:text|textbf|mathrm|boxed)\{([^{}]*)\}", r"\1", s)
    return s.replace("\u2212", "-")


def parse_number(s):
    if s is None:
        return None
    m = _NUM.search(_clean_num_text(s))
    if not m:
        return None
    t = m.group(0).replace(",", "")
    try:
        if "/" in t:
            a, b = t.split("/")
            return float(a) / float(b) if float(b) else None
        return float(t)
    except ValueError:
        return None


def numbers_equal(a, b):
    return a is not None and b is not None and abs(a - b) <= 1e-6 * max(1.0, abs(b))


def last_boxed(s):
    if not s:
        return None
    i = max(s.rfind("\\boxed"), s.rfind("\\fbox"))
    if i < 0:
        return None
    j = i + (6 if s.startswith("\\boxed", i) else 5)
    while j < len(s) and s[j] == " ":
        j += 1
    if j < len(s) and s[j] != "{":
        m = re.match(r"[^\s$]+", s[j:])
        return m.group(0) if m else None
    depth, start = 0, j
    for k in range(j, len(s)):
        if s[k] == "{":
            depth += 1
        elif s[k] == "}":
            depth -= 1
            if depth == 0:
                return s[start + 1:k]
    return None


def extract_answer(text):
    """The last 'Answer:' line, else the last \\boxed{} (gsm8k_extract in eval3_checks.py, generalised)."""
    hits = re.findall(r"answer\s*(?:is)?\s*[:\uff1a]\s*(.+)", text or "", flags=re.I)
    if hits:
        return hits[-1].strip().rstrip(".")
    return last_boxed(text or "")


def _fix_fracs(s):
    subs = s.split("\\frac")
    out = subs[0]
    for sub in subs[1:]:
        out += "\\frac"
        if sub and sub[0] == "{":
            out += sub
        elif len(sub) >= 2:
            a, b = sub[0], sub[1]
            out += ("{" + a + "}{" + b + "}" + sub[2:]) if b != "{" else ("{" + a + "}" + sub[1:])
        else:
            out += sub
    return out


def normalize_math(s):
    if s is None:
        return None
    s = str(s).strip().replace("\n", "").replace("\\!", "")
    s = s.replace("tfrac", "frac").replace("dfrac", "frac").replace("\\left", "").replace("\\right", "")
    s = s.replace("^{\\circ}", "").replace("^\\circ", "").replace("\u00b0", "")
    s = s.replace("\\$", "").replace("$", "").replace("\\%", "").replace("%", "")
    s = s.replace("\\;", "").replace("\\:", "").replace("\\,", "").replace("\\ ", "")
    s = re.sub(r"\\(?:mbox|textbf|textit|mathbf|mathrm|operatorname)\{", r"\\text{", s)
    s = re.sub(r"^(.*?[\d}])\s*\\text\{\s*[a-zA-Z ]+\}(\^\d)?$", r"\1", s)
    s = re.sub(r"\\text\{(.*?)\}", r"\1", s)
    s = s.rstrip(".").strip()
    parts = s.split("=")
    if len(parts) == 2 and len(parts[0].strip()) <= 2:
        s = parts[1]
    s = re.sub(r"\\sqrt(\w)", r"\\sqrt{\1}", s).replace(" ", "")
    s = _fix_fracs(s)
    if re.fullmatch(r"-?\d{1,3}(,\d{3})+(\.\d+)?", s):
        s = s.replace(",", "")
    s = re.sub(r"(?<![\d])\.(\d)", r"0.\1", s)
    m = re.fullmatch(r"(-?\d+)/(\d+)", s)
    if m:
        s = "\\frac{" + m.group(1) + "}{" + m.group(2) + "}"
    s = re.sub(r"(\d+)\.0+$", r"\1", s)
    if re.fullmatch(r"[A-Za-z ]{2,}", s):
        s = s.lower()
    m = re.fullmatch(r"\(?([A-E])\)?", s)
    return m.group(1) if m else s


def math_equal(pred, gold):
    if pred is None:
        return False
    a, b = normalize_math(pred), normalize_math(gold)
    if a == b:
        return True
    return numbers_equal(_plain_number(a), _plain_number(b))


def _plain_number(s):
    """A normalised answer that is exactly a number or \\frac{p}{q}; None for anything else."""
    m = re.fullmatch(r"(-?)\\frac\{(-?\d+)\}\{(\d+)\}", s or "")
    if m:
        q = int(m.group(3))
        return (-1 if m.group(1) else 1) * int(m.group(2)) / q if q else None
    try:
        return float(s) if re.fullmatch(r"-?\d+(?:\.\d+)?", s or "") else None
    except ValueError:
        return None


# ---------------------------------------------------------------- instructions (from eval3_checks.py)

def _rel(n, relation, k):
    if relation == "less than":
        return n < k
    if relation == "at least":
        return n >= k
    raise ValueError(f"unknown relation {relation}")


def count_words(text):
    return len(re.findall(r"\w+", text))


def count_sentences(text):
    """Approximation of nltk punkt: split after . ! ? followed by space and a capital or digit."""
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])", text.strip())
    return len([p for p in parts if p.strip()])


def _c_keywords_existence(v, kw):
    return all(re.search(k, v, flags=re.I) for k in kw["keywords"])


def _c_keywords_frequency(v, kw):
    return _rel(len(re.findall(kw["keyword"].strip(), v, flags=re.I)), kw["relation"], kw["frequency"])


def _c_forbidden(v, kw):
    return not any(re.search(r"\b" + w + r"\b", v, flags=re.I) for w in kw["forbidden_words"])


def _c_letter_freq(v, kw):
    return _rel(collections.Counter(v.lower())[kw["letter"].strip().lower()], kw["let_relation"], kw["let_frequency"])


def _c_num_sentences(v, kw):
    return _rel(count_sentences(v), kw["relation"], kw["num_sentences"])


def _c_num_words(v, kw):
    return _rel(count_words(v), kw["relation"], kw["num_words"])


def _c_num_paragraphs(v, kw):
    paragraphs = re.split(r"\s?\*\*\*\s?", v)
    n = len(paragraphs)
    for i, p in enumerate(paragraphs):
        if not p.strip():
            if i == 0 or i == len(paragraphs) - 1:
                n -= 1
            else:
                return False
    return n == kw["num_paragraphs"]


def _c_nth_paragraph_first_word(v, kw):
    paragraphs = re.split(r"\n\n", v)
    n = len(paragraphs) - sum(1 for p in paragraphs if not p.strip())
    nth = kw["nth_paragraph"]
    if nth > n:
        return False
    p = paragraphs[nth - 1].strip()
    if not p:
        return False
    word = p.split()[0].strip().lstrip("'").lstrip('"')
    first = ""
    for ch in word:
        if ch in {".", ",", "?", "!", "'", '"'}:
            break
        first += ch.lower()
    return n == kw["num_paragraphs"] and first == kw["first_word"].lower()


def _c_placeholders(v, kw):
    return len(re.findall(r"\[.*?\]", v)) >= kw["num_placeholders"]


def _c_postscript(v, kw):
    v = v.lower()
    m = kw["postscript_marker"].strip()
    pat = r"\s*p\.\s?p\.\s?s.*$" if m == "P.P.S" else r"\s*p\.\s?s\..*$" if m == "P.S." else r"\s*" + m.lower() + r".*$"
    return bool(re.findall(pat, v, flags=re.M))


def _c_bullets(v, kw):
    n = len(re.findall(r"^\s*\*[^\*].*$", v, flags=re.M)) + len(re.findall(r"^\s*-.*$", v, flags=re.M))
    return n == kw["num_bullets"]


def _c_constrained(v, kw):
    return any(o in v.strip() for o in ("My answer is yes.", "My answer is no.", "My answer is maybe."))


def _c_highlights(v, kw):
    n = sum(1 for h in re.findall(r"\*[^\n\*]*\*", v) if h.strip("*").strip())
    n += sum(1 for h in re.findall(r"\*\*[^\n\*]*\*\*", v) if h.removeprefix("**").removesuffix("**").strip())
    return n >= kw["num_highlights"]


def _c_sections(v, kw):
    sections = re.split(r"\s?" + kw["section_spliter"].strip() + r"\s?\d+\s?", v)
    return len(sections) - 1 >= kw["num_sections"]


def _c_json(v, kw):
    v = v.strip().removeprefix("```json").removeprefix("```Json").removeprefix("```JSON").removeprefix("```").removesuffix("```").strip()
    try:
        json.loads(v)
    except ValueError:
        return False
    return True


def _c_title(v, kw):
    return any(t.lstrip("<").rstrip(">").strip() for t in re.findall(r"<<[^\n]+>>", v))


def _c_two_responses(v, kw):
    valid = []
    parts = v.split("******")
    for i, r in enumerate(parts):
        if not r.strip():
            if i != 0 and i != len(parts) - 1:
                return False
        else:
            valid.append(r)
    return len(valid) == 2 and valid[0].strip() != valid[1].strip()


def _c_repeat_prompt(v, kw):
    return v.strip().lower().startswith(kw["prompt_to_repeat"].strip().lower())


def _c_end(v, kw):
    return v.strip().strip('"').lower().endswith(kw["end_phrase"].strip().lower())


def _c_capital_freq(v, kw):
    return _rel(sum(1 for w in re.findall(r"\b\w+\b", v) if w.isupper()), kw["capital_relation"], kw["capital_frequency"])


def _c_all_capital(v, kw):
    return v.isupper()


def _c_all_lower(v, kw):
    return v.islower()


def _c_no_comma(v, kw):
    return "," not in v


def _c_quotation(v, kw):
    v = v.strip()
    return len(v) > 1 and v[0] == '"' and v[-1] == '"'


INSTRUCTION_CHECKERS = {
    "keywords:existence": _c_keywords_existence,
    "keywords:frequency": _c_keywords_frequency,
    "keywords:forbidden_words": _c_forbidden,
    "keywords:letter_frequency": _c_letter_freq,
    "length_constraints:number_sentences": _c_num_sentences,
    "length_constraints:number_paragraphs": _c_num_paragraphs,
    "length_constraints:number_words": _c_num_words,
    "length_constraints:nth_paragraph_first_word": _c_nth_paragraph_first_word,
    "detectable_content:number_placeholders": _c_placeholders,
    "detectable_content:postscript": _c_postscript,
    "detectable_format:number_bullet_lists": _c_bullets,
    "detectable_format:constrained_response": _c_constrained,
    "detectable_format:number_highlighted_sections": _c_highlights,
    "detectable_format:multiple_sections": _c_sections,
    "detectable_format:json_format": _c_json,
    "detectable_format:title": _c_title,
    "combination:two_responses": _c_two_responses,
    "combination:repeat_prompt": _c_repeat_prompt,
    "startend:end_checker": _c_end,
    "change_case:capital_word_frequency": _c_capital_freq,
    "change_case:all_capital": _c_all_capital,  # IFEval's english_capital without the language check
    "change_case:all_lowercase": _c_all_lower,  # IFEval's english_lowercase without the language check
    "punctuation:no_comma": _c_no_comma,
    "startend:quotation": _c_quotation,
}


def check_instructions(response, instructions):
    if not (response or "").strip():
        return False
    for ins in instructions:
        kw = {k: v for k, v in (ins.get("kwargs") or {}).items() if v is not None}
        if not INSTRUCTION_CHECKERS[ins["id"]](response, kw):
            return False
    return True


# ---------------------------------------------------------------- scoring one item

def score(item, answer, runner):
    """Returns (score in [0, 1], short note)."""
    kind = item["kind"]
    if kind == "code_tests":
        code = first_code(answer)
        if item.get("strip_model_tests", True):
            code = strip_toplevel_tests(code)
        ok, log = runner.passes((item.get("prefix") or "") + "\n" + code, item["tests"])
        return (1.0 if ok else 0.0), ("" if ok else log[-200:])
    if kind == "math_answer":
        pred = extract_answer(answer)
        if item.get("format", "number") == "number":
            ok = numbers_equal(parse_number(pred), float(item["answer"]))
        else:
            ok = math_equal(pred, item["answer"])
        return (1.0 if ok else 0.0), f"pred={pred!r}"[:200]
    if kind == "instruction":
        return (1.0 if check_instructions(answer, item["instructions"]) else 0.0), ""
    if kind == "test_writing":
        tests = first_code(answer)
        ok, log = runner.passes(item["reference"], tests)
        if not ok:
            return 0.0, "fails on the reference: " + log[-150:]
        killed = sum(0 if runner.passes(b, tests, timeout=6)[0] else 1 for b in item["buggy"])
        return killed / len(item["buggy"]), f"killed {killed}/{len(item['buggy'])}"
    raise ValueError(f"unknown item kind {kind}")
