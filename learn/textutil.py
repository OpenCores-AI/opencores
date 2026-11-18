"""Text helpers ported from opencores-core/train (common.py, build_sft.py, build_sft2.py)."""
import ast
import re
import textwrap

_FENCE = re.compile(r"```(?:python|py)?\s*\n(.*?)```", re.S)


def code_blocks(text):
    return [b.strip() for b in _FENCE.findall(text or "")]


def first_code(text):
    """The longest fenced python block, or the whole text when there is none (as in common.first_code)."""
    blocks = code_blocks(text)
    if blocks:
        return max(blocks, key=len)
    return (text or "").strip()


def suite_code(text):
    """A test suite from a model reply, also when the reply was cut by the token limit: the fence may be
    left open and the last statement unfinished. Only that unfinished tail is dropped (at most 40 lines)."""
    text = text or ""
    code = first_code(text)
    opened = re.split(r"```(?:python|py)?[ \t]*\n", text)
    if len(opened) > 1 and "```" not in opened[-1] and len(opened[-1]) > len(code if code_blocks(text) else ""):
        code = opened[-1].strip()
    lines = code.split("\n")
    for _ in range(min(40, len(lines))):
        try:
            ast.parse("\n".join(lines))
            return "\n".join(lines).strip()
        except (SyntaxError, MemoryError, RecursionError, ValueError):
            lines = lines[:-1]
    return code


def strip_think(text):
    text = re.sub(r"<think>.*?</think>", "", text or "", flags=re.S)
    if "<think>" in text:  # opened, never closed: the answer was cut inside the reasoning
        text = text.split("<think>", 1)[0]
    return text.strip()


def count_asserts(tests):
    return sum(line.lstrip().startswith("assert") for line in (tests or "").split("\n"))


def block(code):
    return f"```python\n{code}\n```"


def label(rate):
    return "very likely" if rate >= 0.99 else "likely" if rate >= 0.74 else "uncertain" if rate >= 0.24 else "unlikely"


def with_docstring(code, task):
    """Returns (stub, full) for a solution made of imports and exactly one single-line def, else None."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return None
    defs = [n for n in tree.body if isinstance(n, ast.FunctionDef)]
    if len(defs) != 1 or any(not isinstance(n, (ast.FunctionDef, ast.Import, ast.ImportFrom)) for n in tree.body):
        return None
    f = defs[0]
    if ast.get_docstring(f) or f.body[0].lineno == f.lineno or '"""' in task or "\\" in task:
        return None
    lines = code.split("\n")
    head, body = lines[: f.body[0].lineno - 1], lines[f.body[0].lineno - 1:]
    if not head or not head[-1].rstrip().endswith(":"):
        return None
    indent = re.match(r"\s*", body[0]).group(0)
    doc = textwrap.indent('"""' + task.strip() + '\n"""', indent)
    return "\n".join(head + [doc]), "\n".join(head + [doc] + body)


def strip_toplevel_tests(code):
    """Drops the model's own top-level asserts, prints and `if __name__ == "__main__"` blocks, so a wrong
    self-test cannot fail an otherwise correct function (from eval3.py)."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return code
    lines, drop = code.split("\n"), set()
    for n in tree.body:
        is_main = (isinstance(n, ast.If) and isinstance(n.test, ast.Compare) and isinstance(n.test.left, ast.Name)
                   and n.test.left.id == "__name__")
        if is_main or isinstance(n, ast.Assert) or (isinstance(n, ast.Expr) and isinstance(n.value, ast.Call)):
            drop.update(range(n.lineno - 1, n.end_lineno))
    return "\n".join(line for i, line in enumerate(lines) if i not in drop)


def clip(text, n):
    text = text or ""
    return text if len(text) <= n else text[:n]
