"""Prompts. SOLVE, VERIFY, REPAIR, PREDICT, PRACTICE are copied from opencores-core/train/build_sft.py,
PROPOSE from selfloop.py, COMPLETE from build_sft2.py and TOPICS/CONTEXTS/LEVELS from gen_tasks.py, so the
model practises in the same format it was trained on. FROM_USER is new: it turns one of the user's own
Code-mode requests into a self-contained exercise; the request text never leaves the machine."""

SOLVE = "{task}\n\nWrite the solution in Python. Answer with only the code in one python code block."
VERIFY = ("{task}\n\nWrite tests for this task as plain assert statements. They must pass on a correct solution and fail on "
          "solutions with small mistakes. Cover edge cases. Answer with only the tests in one python code block.")
REPAIR = ("{task}\n\nThis attempt fails its tests.\n\n```python\n{code}\n```\n\nTest output:\n```\n{log}\n```\n\n"
          "Write a corrected solution. Answer with only the code in one python code block.")
PREDICT = ("{task}\n\nBefore writing any code, estimate how likely you are to solve this correctly on the first try. "
           "Answer with exactly one of: very likely, likely, uncertain, unlikely.")
PRACTICE = ("You failed this task:\n\n{task}\n\nPropose one easier practice task that builds toward it. Give the statement, "
            "then tests as assert statements in one python code block.")
COMPLETE = ["Complete this Python function. Answer with the full function in one python code block.\n\n{stub}",
            "Finish the implementation below. Return the complete function, keeping its docstring, in one python code block.\n\n{stub}",
            "Implement the function described by this signature and docstring. Answer with the whole function in one python code block.\n\n{stub}"]

PROPOSE = """Write one new self-contained Python programming exercise.

Topic: {topic}
Setting: {context}
Difficulty: {level} of 5 ({desc})

Rules:
- The task asks for one function. Give its exact name and signature in the statement.
- Standard library only. No input(), no files, no network, no randomness, no printing.
- Fully specify the behavior, including edge cases and what to return for empty or invalid input.
- Under 200 words. Do not include a solution or tests.

Answer with only the statement."""

FROM_USER = """Below is a programming request someone made, and {what}.

Request:
{request}

{code_part}Write one new self-contained Python programming exercise that practises the same skill.

Rules:
- The task asks for one function. Give its exact name and signature in the statement.
- Standard library only. No input(), no files, no network, no randomness, no printing.
- Do not copy names, numbers, people, places or any personal details from the request.
- Fully specify the behavior, including edge cases and what to return for empty or invalid input.
- Under 200 words. Do not include a solution or tests.

Answer with only the statement."""

TOPICS = [t.strip() for t in """string manipulation; string parsing; regular expressions; text wrapping and formatting; list processing;
nested lists; dictionaries and counting; sets and membership; sorting with custom keys; binary search; two pointers;
sliding window; prefix sums; stacks; queues and deques; heaps and priority queues; linked structures built from dicts;
binary trees represented as nested tuples; graph traversal with BFS; graph traversal with DFS; shortest paths;
topological sorting; union-find; recursion; backtracking; dynamic programming on sequences; dynamic programming on grids;
greedy algorithms; interval merging and scheduling; matrix operations; grid simulation; cellular automata;
state machines; tokenizers and small parsers; expression evaluation; number theory; primes and factorization;
modular arithmetic; base conversion; bit manipulation; combinatorics; exact probability with fractions;
rational arithmetic; big integer arithmetic; geometry with points and segments; date and time arithmetic;
calendar calculations; unit conversion; descriptive statistics; moving averages and smoothing; histogram binning;
linear interpolation; numerical integration; root finding; vector and matrix algebra without libraries;
DNA and RNA sequence processing; codon translation; sequence alignment scoring; chemical formula parsing;
stoichiometry; dilution and concentration calculations; physics kinematics; electrical circuits; energy and battery calculations;
financial calculations; currency rounding; inventory tracking; data validation; CSV parsing from strings;
JSON-like structure transformation; log file analysis from strings; run-length and simple encodings; checksums and hashing by hand;
caching and memoization; iterators and generators; class design with invariants; immutable data records;
rate limiting logic; version string comparison; path and URL normalization; roman numerals and numeral systems;
text diffing; search ranking and scoring; scheduling with constraints; resource allocation; game rules and scoring""".replace("\n", " ").split(";") if t.strip()]

CONTEXTS = ["a genomics lab", "a hospital pharmacy", "a pathology lab", "a clinical trial", "a chemistry lab", "a physics experiment",
            "a weather station", "a solar and battery installation", "a warehouse", "a delivery fleet", "a bank ledger", "an accounting system",
            "a library catalog", "a university course system", "a text editor", "a search engine", "a chat application", "a build system",
            "a version control tool", "a web server log", "a sensor network", "a factory line", "a farm", "a restaurant kitchen",
            "a board game", "a puzzle", "a music playlist", "a map and routes", "a calendar app", "an emergency shelter"]

LEVELS = {1: "very easy, a few lines", 2: "easy, one clear idea", 3: "medium, needs care with edge cases",
          4: "hard, needs a non-obvious algorithm or several interacting rules", 5: "very hard, an algorithmic problem with tricky edge cases"}


def from_user(seed):
    """The FROM_USER prompt for one user seed (see experience.py)."""
    if seed["outcome"] == "fixed":
        what = "the code that finally worked after a failed attempt"
        code_part = f"Code that worked:\n```python\n{seed['final_code']}\n```\n\n"
    elif seed["outcome"] == "failed":
        what = "the last attempt, which failed"
        code_part = f"Failed attempt:\n```python\n{seed['failed_code']}\n```\n\nError:\n```\n{seed['error']}\n```\n\n"
    else:
        what = "code that ran without errors"
        code_part = f"Code:\n```python\n{seed['final_code']}\n```\n\n"
    return FROM_USER.format(what=what, request=seed["request"], code_part=code_part)
