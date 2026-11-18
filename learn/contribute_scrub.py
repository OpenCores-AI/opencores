"""The local filter every contributed item passes before it can be queued (contribute.py). It drops; it never
redacts. A redacted item would still carry the shape of what was removed, and a missed pattern next to a
redacted one is still a leak, so an item with anything suspicious is simply not sent.

Checked on every text of an item (statement, tests, solution, every attempt), for both tiers:
  - secrets: cloud and API keys and tokens of known shapes, private key blocks, passwords inside URLs,
    `password = "..."`-style assignments, long hexadecimal or base64 runs (high-entropy strings)
  - e-mail addresses, except the reserved example domains (example.com, .test, .invalid, ...)
  - phone numbers in the usual written forms
  - home folder paths (/Users/x, /home/x, C:\\Users\\x, ~/) and this computer's user name, full name and host name
  - host names with a public top-level domain, except reserved example domains; URLs to such hosts
  - IPv4 and IPv6 addresses, except loopback, 0.0.0.0 and the documentation ranges
  - length caps per field and for the whole item
  - the programming-exercise shape: the solution parses and defines a function; the tests parse, have at
    least 6 asserts and call a function the solution defines; imports only from a small list of pure
    standard-library modules; no file, process, network, eval/exec or input calls anywhere
Tier 2 items (derived from the user's own work) are also dropped when they repeat 8 or more consecutive
words or code tokens of the user's original request or code (`overlaps_source`).

Known limits: a name, a company or a project term written in plain words is not a pattern and is not caught
(except this computer's own user name and full name). That is why Tier 2 is a separate switch, off by
default, and why the preview shows every item before anything is sent."""
import ast
import getpass
import os
import re
import socket

MAX_TASK = 2000
MIN_TASK = 80
MAX_CODE = 6000
MAX_ITEM_CHARS = 32000
MAX_ATTEMPTS = 8
MIN_ASSERTS = 6

SAFE_IMPORTS = {
    "math", "cmath", "re", "string", "collections", "itertools", "functools", "heapq", "bisect", "typing",
    "dataclasses", "datetime", "fractions", "decimal", "statistics", "operator", "enum", "copy", "textwrap",
    "unicodedata", "array", "numbers", "abc", "calendar", "random", "json", "time", "zoneinfo", "graphlib",
    "__future__", "difflib", "struct", "binascii", "base64", "hashlib", "html", "csv",
}
BANNED_CALLS = {"open", "exec", "eval", "compile", "__import__", "input", "breakpoint", "globals", "locals",
                "vars", "getattr", "setattr", "delattr", "memoryview"}
# Imports are already limited to SAFE_IMPORTS, so a module name used without an import is just undefined.
BANNED_NAMES = {"__builtins__", "builtins", "__loader__", "__spec__", "__import__"}

RESERVED_DOMAINS = re.compile(
    r"(^|\.)(example\.(com|org|net)|example|test|invalid|localhost|local\.test)$", re.I)
SECRET_PATTERNS = [
    ("aws_key", re.compile(r"\b(AKIA|ASIA|AGPA|AIDA|AROA|ANPA)[0-9A-Z]{16}\b")),
    ("github_token", re.compile(r"\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})")),
    ("slack_token", re.compile(r"\bxox[abposr]-[A-Za-z0-9-]{10,}")),
    ("google_key", re.compile(r"\bAIza[0-9A-Za-z_\-]{30,}")),
    ("api_key", re.compile(r"\b(sk|rk|pk)[-_](live|test|ant|proj|or)?[-_]?[A-Za-z0-9_\-]{20,}")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")),
    ("private_key", re.compile(r"-----BEGIN[A-Z0-9 ]*PRIVATE KEY")),
    ("ssh_key", re.compile(r"\bssh-(rsa|ed25519|dss) AAAA")),
    ("url_password", re.compile(r"[a-z][a-z0-9+.\-]*://[^/\s:@'\"]+:[^/\s@'\"]+@", re.I)),
    ("assigned_secret", re.compile(
        r"(pass(word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|auth|credential)s?['\"]?\s*[:=]\s*['\"][^'\"\s]{6,}['\"]",
        re.I)),
    ("bearer", re.compile(r"\b(bearer|basic)\s+[A-Za-z0-9+/=_\-.]{16,}", re.I)),
    ("long_hex", re.compile(r"\b[0-9a-fA-F]{32,}\b")),
    ("long_base64", re.compile(r"(?<![A-Za-z0-9+/])(?=[A-Za-z0-9+/]*[0-9])(?=[A-Za-z0-9+/]*[A-Z])(?=[A-Za-z0-9+/]*[a-z])[A-Za-z0-9+/]{40,}={0,2}")),
]
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@([A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,})")
PHONE = [
    re.compile(r"(?<![\w.])\+\d{1,3}[\s.\-]?\(?\d{1,4}\)?([\s.\-]?\d{2,4}){2,4}(?![\w.])"),
    re.compile(r"\(\d{3}\)\s?\d{3}[\s.\-]\d{4}\b"),
    re.compile(r"(?<![\w.\-])\d{3}[.\-]\d{3}[.\-]\d{4}(?![\w.\-])"),
    re.compile(r"(?<![\w.\-])\d{2,4}[\s\-]\d{4}[\s\-]\d{4}(?![\w.\-])"),
]
HOME_PATH = re.compile(r"(/Users/[^/\s'\"]+|/home/[^/\s'\"]+|/root/|[A-Za-z]:\\\\?Users\\\\?[^\\\s'\"]+|(?<![\w/])~/)")
# Top-level domains that are also common attribute names (item.info, flask.app) count only inside a string
# or a URL; the others count anywhere.
TLDS_STRONG = "com|net|org|io|edu|gov|mil|ai|internal|corp|lan|xyz"
TLDS_WEAK = "dev|app|int|local|home|cloud|info|biz|me|tech|online|site"
HOST = re.compile(r"(?<![\w@.])((?:[A-Za-z0-9](?:[A-Za-z0-9\-]{0,61}[A-Za-z0-9])?\.)+(" + TLDS_STRONG + "|" + TLDS_WEAK
                  + r"|[a-z]{2}\.[a-z]{2}))(?![\w(])", re.I)
WEAK_TLD = re.compile(r"^(" + TLDS_WEAK + r")$", re.I)
IPV4 = re.compile(r"(?<![\w.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\w.])")
IPV6 = re.compile(r"(?<![\w:\[])[0-9A-Fa-f:]{2,39}(?![\w:])")
IPV4_ALLOWED = ("127.0.0.1", "0.0.0.0", "255.255.255.255")
IPV4_DOC = ("192.0.2.", "198.51.100.", "203.0.113.")
GENERIC_USERS = {"user", "users", "admin", "root", "test", "guest", "ubuntu", "runner", "debian", "pi", "mac", "home",
                 "owner", "default", "nobody", "demo", "dev", "opencores", "core"}


def local_names():
    """This computer's user name, the words of the user's full name, and the host name: words that must never
    leave in an item. Short or generic words are left out (they would drop every item for no protection)."""
    out = set()
    try:
        out.add(getpass.getuser())
    except Exception:  # noqa: BLE001
        pass
    out.add(os.path.basename(os.path.expanduser("~")))
    try:
        import pwd
        gecos = pwd.getpwuid(os.getuid()).pw_gecos or ""
        out.update(re.findall(r"[^\W\d_]{3,}", gecos))
    except Exception:  # noqa: BLE001
        pass
    try:
        host = socket.gethostname().split(".")[0]
        out.add(host)
        out.update(p for p in re.split(r"[-_]", host) if len(p) >= 4)
    except Exception:  # noqa: BLE001
        pass
    return {w.lower() for w in out if w and len(w) >= 3 and w.lower() not in GENERIC_USERS}


def _in_string_or_url(text, pos):
    line_start = text.rfind("\n", 0, pos) + 1
    before = text[line_start:pos]
    return before.endswith(("://", "@")) or (before.count("'") % 2 == 1) or (before.count('"') % 2 == 1)


def _reserved_host(host):
    return bool(RESERVED_DOMAINS.search(host.rstrip(".").lower()))


def text_problem(text, names=()):
    """The first reason this text must not leave the computer, or None."""
    for name, rx in SECRET_PATTERNS:
        if rx.search(text):
            return "secret:" + name
    for m in EMAIL.finditer(text):
        if not _reserved_host(m.group(1)):
            return "email"
    for rx in PHONE:
        if rx.search(text):
            return "phone"
    if HOME_PATH.search(text):
        return "home_path"
    for m in HOST.finditer(text):
        if _reserved_host(m.group(1)):
            continue
        if WEAK_TLD.match(m.group(2)) and not _in_string_or_url(text, m.start()):
            continue
        return "hostname"
    for m in IPV4.finditer(text):
        ip = m.group(0)
        if all(0 <= int(p) <= 255 for p in m.groups()) and ip not in IPV4_ALLOWED and not ip.startswith(IPV4_DOC):
            return "ip"
    for m in IPV6.finditer(text):
        s = m.group(0).lower()
        groups = [g for g in s.split(":") if g]
        if (("::" in s and len(groups) >= 3) or s.count(":") >= 5) and all(len(g) <= 4 for g in groups) \
                and not s.startswith("2001:db8"):
            return "ip"
    if names:
        low = text.lower()
        for n in names:
            if re.search(r"(?<![a-z0-9])" + re.escape(n) + r"(?![a-z0-9])", low):
                return "local_name"
    return None


def _defined_functions(tree):
    return {n.name for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))} | {
        n.name for n in tree.body if isinstance(n, ast.ClassDef)}


def code_problem(code):
    """Reasons a piece of exercise code is not in the allowed shape, or None."""
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError):
        return "does_not_parse"
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                if a.name.split(".")[0] not in SAFE_IMPORTS:
                    return "import:" + a.name.split(".")[0]
        elif isinstance(node, ast.ImportFrom):
            if node.level or not node.module or node.module.split(".")[0] not in SAFE_IMPORTS:
                return "import:" + str(node.module)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in BANNED_CALLS:
            return "call:" + node.func.id
        elif isinstance(node, ast.Name) and node.id in BANNED_NAMES:
            return "name:" + node.id
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__") and node.attr not in ("__init__", "__name__", "__len__",
                                                                                                    "__eq__", "__lt__", "__repr__", "__str__"):
            return "dunder:" + node.attr
    return None


def exercise_problem(task, tests, solution):
    """None when (task, tests, solution) has the shape of a self-contained programming exercise."""
    if not isinstance(task, str) or not MIN_TASK <= len(task) <= MAX_TASK:
        return "task_length"
    for name, code in (("tests", tests), ("solution", solution)):
        if not isinstance(code, str) or not code.strip() or len(code) > MAX_CODE:
            return name + "_length"
    p = code_problem(solution) or code_problem(tests)
    if p:
        return p
    sol, tst = ast.parse(solution), ast.parse(tests)
    defined = _defined_functions(sol)
    if not any(isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) for n in sol.body):
        return "no_function"
    asserts = sum(isinstance(n, ast.Assert) for n in ast.walk(tst))
    if asserts < MIN_ASSERTS:
        return "too_few_asserts"
    called = {n.func.id for n in ast.walk(tst) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)}
    if not called & defined:
        return "tests_do_not_call_solution"
    return None


def _tokens(text):
    return re.findall(r"[A-Za-z_][A-Za-z0-9_]*|\d+|[^\sA-Za-z0-9_]", text.lower())


def ngrams(text, n=8):
    t = _tokens(text)
    return {tuple(t[i:i + n]) for i in range(max(0, len(t) - n + 1))}


def overlaps_source(item_texts, source_texts, n=8):
    """True when any item text repeats n consecutive tokens of the user's original request or code."""
    src = set()
    for s in source_texts:
        if s:
            src |= ngrams(s, n)
    if not src:
        return False
    return any(ngrams(t, n) & src for t in item_texts if t)


def item_problem(item, names=()):
    """The reason an item must be dropped, or None. Checks the shape, the sizes and every text."""
    p = exercise_problem(item.get("task"), item.get("tests"), item.get("solution"))
    if p:
        return "shape:" + p
    atts = item.get("attempts") or []
    if len(atts) > MAX_ATTEMPTS:
        return "too_many_attempts"
    texts = [item["task"], item["tests"], item["solution"]]
    for a in atts:
        code = a.get("code") or ""
        if len(code) > MAX_CODE:
            return "attempt_length"
        texts.append(code)
        if a.get("error"):
            texts.append(a["error"])
    if sum(len(t) for t in texts) > MAX_ITEM_CHARS:
        return "item_length"
    for t in texts:
        p = text_problem(t, names)
        if p:
            return p
    return None
