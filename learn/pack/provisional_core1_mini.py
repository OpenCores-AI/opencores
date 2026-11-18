"""Builds the PROVISIONAL learning pack for Core-1 mini (learn/pack/Core-1-mini/), used for the first real
end-to-end run on Linux (learn/REAL-RUN-linux.md). It is to be replaced by the final, curated pack.

Every item is written here (coding problems, references and tests by hand; maths and instruction items
from templates with computed answers; test-writing buggy versions are mutants of a hand-written reference
that fail its hand-written tests). Nothing is taken from HumanEval, MBPP, GSM8K, MATH or IFEval. The replay
set is a stratified sample of the Core-1 mini training data (sft_4b2.jsonl, rows {"kind", "messages"}).

    python3 learn/pack/provisional_core1_mini.py --out /tmp/pack-src --replay-from sft_4b2.jsonl --replay-rows 400
    python3 -m learn pack build learn/pack/Core-1-mini --model Core-1-mini --size-b 4 --provisional \\
        --suite /tmp/pack-src/suite.jsonl --health /tmp/pack-src/health.jsonl --replay /tmp/pack-src/replay.jsonl \\
        --hf-config /tmp/pack-src/hf-config --min-per-area 40
"""
import argparse
import json
import os
import random
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from learn import sandbox  # noqa: E402

CODE_SUFFIX = "\n\nAnswer with only the function in one python code block."
TW_SUFFIX = ("\n\nWrite tests for this function as plain assert statements. They must pass on a correct implementation "
             "and fail on implementations with small mistakes. Do not write the function itself. Answer with only the "
             "tests in one python code block.")

# (name, statement, reference, tests). Statements give the exact signature and every edge case.
CODING = [
    ("run_length", "Write a Python function `run_length(s: str) -> list` that returns the run-length encoding of s as a list of (character, count) tuples, in order. An empty string gives [].",
     "def run_length(s):\n    out = []\n    for ch in s:\n        if out and out[-1][0] == ch:\n            out[-1] = (ch, out[-1][1] + 1)\n        else:\n            out.append((ch, 1))\n    return out",
     "assert run_length('') == []\nassert run_length('a') == [('a', 1)]\nassert run_length('aaabcc') == [('a', 3), ('b', 1), ('c', 2)]\nassert run_length('abab') == [('a', 1), ('b', 1), ('a', 1), ('b', 1)]\nassert run_length('zzzz') == [('z', 4)]\nassert run_length('aAa') == [('a', 1), ('A', 1), ('a', 1)]"),
    ("second_largest", "Write a Python function `second_largest(nums: list) -> int | None` that returns the second largest DISTINCT value in nums, or None if there are fewer than two distinct values.",
     "def second_largest(nums):\n    u = sorted(set(nums))\n    return u[-2] if len(u) >= 2 else None",
     "assert second_largest([3, 1, 2]) == 2\nassert second_largest([5, 5, 5]) is None\nassert second_largest([]) is None\nassert second_largest([7]) is None\nassert second_largest([4, 4, 3]) == 3\nassert second_largest([-1, -5, -3]) == -3\nassert second_largest([10, 9, 10, 8]) == 9"),
    ("merge_intervals", "Write a Python function `merge_intervals(intervals: list) -> list` that merges overlapping closed intervals given as [start, end] lists and returns the merged intervals sorted by start, as lists. Intervals that only touch (end == next start) are merged too. The input may be unsorted and empty.",
     "def merge_intervals(intervals):\n    out = []\n    for s, e in sorted(intervals):\n        if out and s <= out[-1][1]:\n            out[-1][1] = max(out[-1][1], e)\n        else:\n            out.append([s, e])\n    return out",
     "assert merge_intervals([]) == []\nassert merge_intervals([[1, 3], [2, 6], [8, 10]]) == [[1, 6], [8, 10]]\nassert merge_intervals([[1, 4], [4, 5]]) == [[1, 5]]\nassert merge_intervals([[5, 6], [1, 2]]) == [[1, 2], [5, 6]]\nassert merge_intervals([[1, 10], [2, 3], [4, 5]]) == [[1, 10]]\nassert merge_intervals([[3, 3]]) == [[3, 3]]"),
    ("is_balanced", "Write a Python function `is_balanced(s: str) -> bool` that returns True if every bracket in s among (), [] and {} is closed in the right order. Other characters are ignored. The empty string is balanced.",
     "def is_balanced(s):\n    pairs = {')': '(', ']': '[', '}': '{'}\n    st = []\n    for c in s:\n        if c in '([{':\n            st.append(c)\n        elif c in pairs:\n            if not st or st.pop() != pairs[c]:\n                return False\n    return not st",
     "assert is_balanced('')\nassert is_balanced('a(b[c]{d})e')\nassert not is_balanced('(]')\nassert not is_balanced('((')\nassert not is_balanced(')(')\nassert is_balanced('{[()()]}')\nassert not is_balanced('{[(])}')"),
    ("rotate_matrix", "Write a Python function `rotate_matrix(m: list) -> list` that returns a new matrix equal to the square matrix m (a list of lists) rotated 90 degrees clockwise. An empty list gives [].",
     "def rotate_matrix(m):\n    return [list(r) for r in zip(*m[::-1])]",
     "assert rotate_matrix([]) == []\nassert rotate_matrix([[1]]) == [[1]]\nassert rotate_matrix([[1, 2], [3, 4]]) == [[3, 1], [4, 2]]\nassert rotate_matrix([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [[7, 4, 1], [8, 5, 2], [9, 6, 3]]\nm = [[1, 2], [3, 4]]\nrotate_matrix(m)\nassert m == [[1, 2], [3, 4]]"),
    ("word_freq", "Write a Python function `word_freq(text: str) -> dict` that counts words case-insensitively. A word is a maximal run of letters a-z (after lowercasing); everything else separates words. Return a dict word -> count.",
     "import re\ndef word_freq(text):\n    out = {}\n    for w in re.findall(r'[a-z]+', text.lower()):\n        out[w] = out.get(w, 0) + 1\n    return out",
     "assert word_freq('') == {}\nassert word_freq('The the THE') == {'the': 3}\nassert word_freq(\"it's 2 cats, 3 dogs\") == {'it': 1, 's': 1, 'cats': 1, 'dogs': 1}\nassert word_freq('a-b a') == {'a': 2, 'b': 1}\nassert word_freq('123 !!') == {}\nassert word_freq('Hello, World. hello') == {'hello': 2, 'world': 1}"),
    ("to_base", "Write a Python function `to_base(n: int, b: int) -> str` that writes the integer n in base b (2 <= b <= 16) using digits 0-9 and lowercase a-f. Negative numbers get a leading '-'. Zero is '0'.",
     "def to_base(n, b):\n    if n == 0:\n        return '0'\n    d = '0123456789abcdef'\n    neg = n < 0\n    n = abs(n)\n    out = ''\n    while n:\n        out = d[n % b] + out\n        n //= b\n    return '-' + out if neg else out",
     "assert to_base(0, 2) == '0'\nassert to_base(10, 2) == '1010'\nassert to_base(255, 16) == 'ff'\nassert to_base(-255, 16) == '-ff'\nassert to_base(7, 7) == '10'\nassert to_base(35, 3) == '1022'\nassert to_base(1, 16) == '1'"),
    ("flatten", "Write a Python function `flatten(x: list) -> list` that flattens arbitrarily nested lists into one list, keeping order. Only lists are flattened; tuples and strings are kept as single items.",
     "def flatten(x):\n    out = []\n    for v in x:\n        if isinstance(v, list):\n            out.extend(flatten(v))\n        else:\n            out.append(v)\n    return out",
     "assert flatten([]) == []\nassert flatten([1, [2, [3, [4]]], 5]) == [1, 2, 3, 4, 5]\nassert flatten([[], [[]]]) == []\nassert flatten(['ab', (1, 2)]) == ['ab', (1, 2)]\nassert flatten([[1, 2], [3], 4]) == [1, 2, 3, 4]\nassert flatten([[[['x']]]]) == ['x']"),
    ("caesar", "Write a Python function `caesar(s: str, k: int) -> str` that shifts every ASCII letter of s by k positions in the alphabet, wrapping around and keeping case. k may be negative or larger than 26. Other characters are unchanged.",
     "def caesar(s, k):\n    out = []\n    for c in s:\n        if 'a' <= c <= 'z':\n            out.append(chr((ord(c) - 97 + k) % 26 + 97))\n        elif 'A' <= c <= 'Z':\n            out.append(chr((ord(c) - 65 + k) % 26 + 65))\n        else:\n            out.append(c)\n    return ''.join(out)",
     "assert caesar('abc', 1) == 'bcd'\nassert caesar('xyz', 3) == 'abc'\nassert caesar('Hello, World!', 13) == 'Uryyb, Jbeyq!'\nassert caesar('abc', -1) == 'zab'\nassert caesar('abc', 27) == 'bcd'\nassert caesar('', 5) == ''\nassert caesar('Zz9', 1) == 'Aa9'"),
    ("count_islands", "Write a Python function `count_islands(grid: list) -> int` where grid is a list of equal-length strings of '1' (land) and '0' (water). Return the number of islands: groups of land cells connected horizontally or vertically (not diagonally). An empty grid has 0 islands.",
     "def count_islands(grid):\n    if not grid:\n        return 0\n    h, w = len(grid), len(grid[0])\n    seen = set()\n    n = 0\n    for i in range(h):\n        for j in range(w):\n            if grid[i][j] == '1' and (i, j) not in seen:\n                n += 1\n                st = [(i, j)]\n                seen.add((i, j))\n                while st:\n                    a, b = st.pop()\n                    for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):\n                        if 0 <= c < h and 0 <= d < w and grid[c][d] == '1' and (c, d) not in seen:\n                            seen.add((c, d))\n                            st.append((c, d))\n    return n",
     "assert count_islands([]) == 0\nassert count_islands(['0']) == 0\nassert count_islands(['1']) == 1\nassert count_islands(['11000', '11000', '00100', '00011']) == 3\nassert count_islands(['101', '010', '101']) == 5\nassert count_islands(['111', '101', '111']) == 1"),
    ("parse_duration", "Write a Python function `parse_duration(s: str) -> int` that converts a duration like '1h30m', '45s', '2h5s' or '10m' into seconds. Units are h, m and s, each used at most once, in that order. Return -1 for an empty or malformed string.",
     "import re\ndef parse_duration(s):\n    m = re.fullmatch(r'(?:(\\d+)h)?(?:(\\d+)m)?(?:(\\d+)s)?', s)\n    if not s or not m:\n        return -1\n    h, mi, se = (int(x) if x else 0 for x in m.groups())\n    return h * 3600 + mi * 60 + se",
     "assert parse_duration('1h30m') == 5400\nassert parse_duration('45s') == 45\nassert parse_duration('2h5s') == 7205\nassert parse_duration('10m') == 600\nassert parse_duration('') == -1\nassert parse_duration('5x') == -1\nassert parse_duration('30m1h') == -1\nassert parse_duration('0h0m0s') == 0"),
    ("lcs_length", "Write a Python function `lcs_length(a: str, b: str) -> int` that returns the length of the longest common subsequence of a and b.",
     "def lcs_length(a, b):\n    prev = [0] * (len(b) + 1)\n    for x in a:\n        cur = [0]\n        for j, y in enumerate(b):\n            cur.append(prev[j] + 1 if x == y else max(prev[j + 1], cur[j]))\n        prev = cur\n    return prev[-1]",
     "assert lcs_length('', 'abc') == 0\nassert lcs_length('abc', 'abc') == 3\nassert lcs_length('abcde', 'ace') == 3\nassert lcs_length('abc', 'def') == 0\nassert lcs_length('AGGTAB', 'GXTXAYB') == 4\nassert lcs_length('aaaa', 'aa') == 2"),
    ("roman_to_int", "Write a Python function `roman_to_int(s: str) -> int` that converts a valid uppercase Roman numeral (1 to 3999, standard subtractive forms) to an integer.",
     "def roman_to_int(s):\n    v = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500, 'M': 1000}\n    t = 0\n    for i, c in enumerate(s):\n        if i + 1 < len(s) and v[c] < v[s[i + 1]]:\n            t -= v[c]\n        else:\n            t += v[c]\n    return t",
     "assert roman_to_int('III') == 3\nassert roman_to_int('IV') == 4\nassert roman_to_int('IX') == 9\nassert roman_to_int('LVIII') == 58\nassert roman_to_int('MCMXCIV') == 1994\nassert roman_to_int('MMMCMXCIX') == 3999\nassert roman_to_int('XL') == 40"),
    ("chunk", "Write a Python function `chunk(xs: list, n: int) -> list` that splits xs into consecutive lists of length n; the last one may be shorter. Raise ValueError if n < 1.",
     "def chunk(xs, n):\n    if n < 1:\n        raise ValueError('n must be positive')\n    return [xs[i:i + n] for i in range(0, len(xs), n)]",
     "assert chunk([], 3) == []\nassert chunk([1, 2, 3, 4, 5], 2) == [[1, 2], [3, 4], [5]]\nassert chunk([1, 2, 3], 3) == [[1, 2, 3]]\nassert chunk([1, 2], 5) == [[1, 2]]\ntry:\n    chunk([1], 0)\n    raise AssertionError('no error')\nexcept ValueError:\n    pass\nassert chunk(list('abcd'), 1) == [['a'], ['b'], ['c'], ['d']]"),
    ("median", "Write a Python function `median(nums: list) -> float` that returns the median of a non-empty list of numbers as a float (the mean of the two middle values for an even length). Do not modify the input.",
     "def median(nums):\n    s = sorted(nums)\n    n = len(s)\n    return float(s[n // 2]) if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2",
     "assert median([3]) == 3.0\nassert median([3, 1, 2]) == 2.0\nassert median([4, 1, 3, 2]) == 2.5\nassert median([-5, 5]) == 0.0\nxs = [3, 1, 2]\nmedian(xs)\nassert xs == [3, 1, 2]\nassert isinstance(median([1, 2, 3]), float)"),
    ("valid_ipv4", "Write a Python function `valid_ipv4(s: str) -> bool` that returns True if s is a dotted IPv4 address: exactly four parts, each a decimal number 0-255 made only of digits, with no leading zeros (except '0' itself).",
     "def valid_ipv4(s):\n    parts = s.split('.')\n    if len(parts) != 4:\n        return False\n    for p in parts:\n        if not p.isdigit() or not p.isascii() or (len(p) > 1 and p[0] == '0') or int(p) > 255:\n            return False\n    return True",
     "assert valid_ipv4('192.168.0.1')\nassert valid_ipv4('0.0.0.0')\nassert valid_ipv4('255.255.255.255')\nassert not valid_ipv4('256.1.1.1')\nassert not valid_ipv4('1.2.3')\nassert not valid_ipv4('01.2.3.4')\nassert not valid_ipv4('1.2.3.4.5')\nassert not valid_ipv4('1.2.-3.4')\nassert not valid_ipv4('a.b.c.d')"),
    ("pascal_row", "Write a Python function `pascal_row(n: int) -> list` that returns row n of Pascal's triangle (row 0 is [1], row 1 is [1, 1]).",
     "def pascal_row(n):\n    row = [1]\n    for _ in range(n):\n        row = [1] + [row[i] + row[i + 1] for i in range(len(row) - 1)] + [1]\n    return row",
     "assert pascal_row(0) == [1]\nassert pascal_row(1) == [1, 1]\nassert pascal_row(2) == [1, 2, 1]\nassert pascal_row(4) == [1, 4, 6, 4, 1]\nassert pascal_row(6) == [1, 6, 15, 20, 15, 6, 1]\nassert sum(pascal_row(10)) == 1024"),
    ("dedupe_keep_order", "Write a Python function `dedupe(xs: list) -> list` that removes repeated items, keeping the first occurrence of each, in the original order. Items are hashable.",
     "def dedupe(xs):\n    seen = set()\n    out = []\n    for x in xs:\n        if x not in seen:\n            seen.add(x)\n            out.append(x)\n    return out",
     "assert dedupe([]) == []\nassert dedupe([1, 2, 1, 3, 2]) == [1, 2, 3]\nassert dedupe(['b', 'a', 'b']) == ['b', 'a']\nassert dedupe([1, 1, 1]) == [1]\nassert dedupe([3, 2, 1]) == [3, 2, 1]\nassert dedupe([(1, 2), (1, 2), 0]) == [(1, 2), 0]"),
    ("max_subarray", "Write a Python function `max_subarray(nums: list) -> int` that returns the largest sum of a non-empty contiguous subarray of nums (nums is non-empty and may be all negative).",
     "def max_subarray(nums):\n    best = cur = nums[0]\n    for x in nums[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best",
     "assert max_subarray([1]) == 1\nassert max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]) == 6\nassert max_subarray([-3, -1, -2]) == -1\nassert max_subarray([5, 4, -1, 7, 8]) == 23\nassert max_subarray([2, -1, 2]) == 3\nassert max_subarray([0, 0]) == 0"),
    ("version_cmp", "Write a Python function `version_cmp(a: str, b: str) -> int` that compares dotted version strings like '1.2.10' numerically part by part, treating missing parts as 0. Return -1 if a < b, 0 if equal, 1 if a > b.",
     "def version_cmp(a, b):\n    x = [int(p) for p in a.split('.')]\n    y = [int(p) for p in b.split('.')]\n    n = max(len(x), len(y))\n    x += [0] * (n - len(x))\n    y += [0] * (n - len(y))\n    return (x > y) - (x < y)",
     "assert version_cmp('1.0', '1') == 0\nassert version_cmp('1.2.10', '1.2.9') == 1\nassert version_cmp('1.2', '1.10') == -1\nassert version_cmp('2', '1.99') == 1\nassert version_cmp('0.0.1', '0.0.1') == 0\nassert version_cmp('1.0.0.1', '1') == 1"),
    ("prime_factors", "Write a Python function `prime_factors(n: int) -> list` that returns the prime factors of n >= 2 in non-decreasing order, with repetition (12 -> [2, 2, 3]).",
     "def prime_factors(n):\n    out = []\n    d = 2\n    while d * d <= n:\n        while n % d == 0:\n            out.append(d)\n            n //= d\n        d += 1\n    if n > 1:\n        out.append(n)\n    return out",
     "assert prime_factors(2) == [2]\nassert prime_factors(12) == [2, 2, 3]\nassert prime_factors(97) == [97]\nassert prime_factors(360) == [2, 2, 2, 3, 3, 5]\nassert prime_factors(49) == [7, 7]\nassert prime_factors(2 * 3 * 101) == [2, 3, 101]"),
    ("snake_case", "Write a Python function `snake_case(name: str) -> str` that converts a camelCase or PascalCase identifier to snake_case: an underscore before every uppercase letter that is not at the start, and everything lowercased. Runs of capitals are split letter by letter ('HTTPServer' -> 'h_t_t_p_server').",
     "def snake_case(name):\n    out = []\n    for i, c in enumerate(name):\n        if c.isupper() and i > 0:\n            out.append('_')\n        out.append(c.lower())\n    return ''.join(out)",
     "assert snake_case('camelCase') == 'camel_case'\nassert snake_case('PascalCase') == 'pascal_case'\nassert snake_case('x') == 'x'\nassert snake_case('') == ''\nassert snake_case('getHTTP') == 'get_h_t_t_p'\nassert snake_case('already_snake') == 'already_snake'"),
    ("anagram_groups", "Write a Python function `anagram_groups(words: list) -> list` that groups words that are anagrams of each other. Each group keeps the input order of its words, and groups are ordered by the position of their first word in the input.",
     "def anagram_groups(words):\n    groups = {}\n    for w in words:\n        groups.setdefault(''.join(sorted(w)), []).append(w)\n    return list(groups.values())",
     "assert anagram_groups([]) == []\nassert anagram_groups(['eat', 'tea', 'tan', 'ate', 'nat', 'bat']) == [['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']]\nassert anagram_groups(['a']) == [['a']]\nassert anagram_groups(['ab', 'ba', 'ab']) == [['ab', 'ba', 'ab']]\nassert anagram_groups(['x', 'y']) == [['x'], ['y']]"),
    ("bin_search_first", "Write a Python function `first_index(xs: list, target) -> int` that returns the index of the first occurrence of target in the sorted list xs, or -1 if absent. It must run in O(log n).",
     "def first_index(xs, target):\n    lo, hi = 0, len(xs)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if xs[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid\n    return lo if lo < len(xs) and xs[lo] == target else -1",
     "assert first_index([], 1) == -1\nassert first_index([1, 2, 2, 2, 3], 2) == 1\nassert first_index([1, 2, 3], 4) == -1\nassert first_index([1, 2, 3], 0) == -1\nassert first_index([5, 5, 5], 5) == 0\nassert first_index([1, 3, 5, 7], 7) == 3"),
    ("matrix_mult", "Write a Python function `matmul(a: list, b: list) -> list` that multiplies two matrices given as lists of rows. Raise ValueError if the inner dimensions do not match.",
     "def matmul(a, b):\n    if not a or not b or len(a[0]) != len(b):\n        raise ValueError('shape mismatch')\n    return [[sum(a[i][k] * b[k][j] for k in range(len(b))) for j in range(len(b[0]))] for i in range(len(a))]",
     "assert matmul([[1, 2], [3, 4]], [[5, 6], [7, 8]]) == [[19, 22], [43, 50]]\nassert matmul([[1, 2, 3]], [[1], [2], [3]]) == [[14]]\nassert matmul([[2]], [[3]]) == [[6]]\ntry:\n    matmul([[1, 2]], [[1, 2]])\n    raise AssertionError('no error')\nexcept ValueError:\n    pass\nassert matmul([[1, 0], [0, 1]], [[4, 5], [6, 7]]) == [[4, 5], [6, 7]]"),
    ("top_k_frequent", "Write a Python function `top_k(xs: list, k: int) -> list` that returns the k most frequent items of xs, most frequent first; ties are broken by the smaller item first. If there are fewer than k distinct items, return them all.",
     "def top_k(xs, k):\n    c = {}\n    for x in xs:\n        c[x] = c.get(x, 0) + 1\n    return sorted(c, key=lambda x: (-c[x], x))[:k]",
     "assert top_k([], 2) == []\nassert top_k([1, 1, 2, 2, 3], 2) == [1, 2]\nassert top_k([3, 3, 1, 2, 2, 2], 1) == [2]\nassert top_k(['b', 'a'], 5) == ['a', 'b']\nassert top_k([4, 4, 5, 5, 6, 6, 6], 2) == [6, 4]\nassert top_k([7], 0) == []"),
    ("compress_ranges", "Write a Python function `compress_ranges(nums: list) -> str` that takes a sorted list of distinct integers and returns a string of comma-separated ranges: consecutive runs of three or more numbers become 'a-b', other numbers are listed alone. Example: [1,2,3,5,7,8,9,10] -> '1-3,5,7-10' and [1,2] -> '1,2'.",
     "def compress_ranges(nums):\n    out, i = [], 0\n    while i < len(nums):\n        j = i\n        while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:\n            j += 1\n        if j - i >= 2:\n            out.append(f'{nums[i]}-{nums[j]}')\n        else:\n            out.extend(str(x) for x in nums[i:j + 1])\n        i = j + 1\n    return ','.join(out)",
     "assert compress_ranges([]) == ''\nassert compress_ranges([1, 2, 3, 5, 7, 8, 9, 10]) == '1-3,5,7-10'\nassert compress_ranges([1, 2]) == '1,2'\nassert compress_ranges([-3, -2, -1, 0]) == '-3-0'\nassert compress_ranges([4]) == '4'\nassert compress_ranges([1, 3, 5]) == '1,3,5'"),
    ("gcd_list", "Write a Python function `gcd_list(nums: list) -> int` that returns the greatest common divisor of a non-empty list of integers, always non-negative. The gcd of all zeros is 0.",
     "def gcd_list(nums):\n    g = 0\n    for x in nums:\n        a, b = abs(g), abs(x)\n        while b:\n            a, b = b, a % b\n        g = a\n    return g",
     "assert gcd_list([12, 18]) == 6\nassert gcd_list([7]) == 7\nassert gcd_list([0, 0]) == 0\nassert gcd_list([-4, 6]) == 2\nassert gcd_list([17, 34, 51]) == 17\nassert gcd_list([0, 9]) == 9\nassert gcd_list([5, 7]) == 1"),
    ("spiral_order", "Write a Python function `spiral(m: list) -> list` that returns the elements of a rectangular matrix in clockwise spiral order starting at the top-left. An empty matrix gives [].",
     "def spiral(m):\n    out = []\n    m = [list(r) for r in m]\n    while m:\n        out += m.pop(0)\n        m = [list(r) for r in zip(*m)][::-1]\n    return out",
     "assert spiral([]) == []\nassert spiral([[1]]) == [1]\nassert spiral([[1, 2], [3, 4]]) == [1, 2, 4, 3]\nassert spiral([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [1, 2, 3, 6, 9, 8, 7, 4, 5]\nassert spiral([[1, 2, 3, 4], [5, 6, 7, 8]]) == [1, 2, 3, 4, 8, 7, 6, 5]\nassert spiral([[1], [2], [3]]) == [1, 2, 3]"),
    ("eval_rpn", "Write a Python function `eval_rpn(tokens: list) -> int` that evaluates a reverse Polish notation expression with integer operands and the operators + - * /. Division truncates toward zero (like int(a / b)).",
     "def eval_rpn(tokens):\n    st = []\n    for t in tokens:\n        if t in '+-*/' and len(t) == 1:\n            b, a = st.pop(), st.pop()\n            st.append(a + b if t == '+' else a - b if t == '-' else a * b if t == '*' else int(a / b))\n        else:\n            st.append(int(t))\n    return st[0]",
     "assert eval_rpn(['2', '1', '+', '3', '*']) == 9\nassert eval_rpn(['4', '13', '5', '/', '+']) == 6\nassert eval_rpn(['7', '-2', '/']) == -3\nassert eval_rpn(['5']) == 5\nassert eval_rpn(['3', '4', '-']) == -1\nassert eval_rpn(['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+']) == 22"),
    ("longest_unique_substring", "Write a Python function `longest_unique(s: str) -> int` that returns the length of the longest substring of s without repeated characters.",
     "def longest_unique(s):\n    last, start, best = {}, 0, 0\n    for i, c in enumerate(s):\n        if c in last and last[c] >= start:\n            start = last[c] + 1\n        last[c] = i\n        best = max(best, i - start + 1)\n    return best",
     "assert longest_unique('') == 0\nassert longest_unique('abcabcbb') == 3\nassert longest_unique('bbbbb') == 1\nassert longest_unique('pwwkew') == 3\nassert longest_unique('abba') == 2\nassert longest_unique('dvdf') == 3"),
    ("transpose_csv", "Write a Python function `column_sums(csv_text: str) -> list` that takes CSV text with a header line followed by rows of integers (comma-separated, no quoting) and returns the sum of each column as a list of ints. Blank lines are ignored. With no data rows, return a list of zeros, one per header column.",
     "def column_sums(csv_text):\n    lines = [l for l in csv_text.splitlines() if l.strip()]\n    n = len(lines[0].split(','))\n    sums = [0] * n\n    for l in lines[1:]:\n        for i, v in enumerate(l.split(',')):\n            sums[i] += int(v)\n    return sums",
     "assert column_sums('a,b\\n1,2\\n3,4') == [4, 6]\nassert column_sums('x\\n5\\n\\n6\\n') == [11]\nassert column_sums('a,b,c') == [0, 0, 0]\nassert column_sums('a,b\\n-1,1\\n') == [-1, 1]\nassert column_sums('p,q\\n 1, 2\\n10,20') == [11, 22]"),
    ("days_between", "Write a Python function `days_between(a: str, b: str) -> int` that returns the absolute number of days between two dates written 'YYYY-MM-DD'. You may use the datetime module.",
     "import datetime\ndef days_between(a, b):\n    d = lambda s: datetime.date.fromisoformat(s)\n    return abs((d(b) - d(a)).days)",
     "assert days_between('2024-01-01', '2024-01-01') == 0\nassert days_between('2024-01-01', '2024-03-01') == 60\nassert days_between('2023-01-01', '2023-03-01') == 59\nassert days_between('2024-12-31', '2024-01-01') == 365\nassert days_between('1999-12-31', '2000-01-01') == 1"),
    ("is_rotation", "Write a Python function `is_rotation(a: str, b: str) -> bool` that returns True if b can be obtained by rotating a (moving some prefix of a to its end). Two empty strings are rotations of each other.",
     "def is_rotation(a, b):\n    return len(a) == len(b) and b in a + a",
     "assert is_rotation('', '')\nassert is_rotation('waterbottle', 'erbottlewat')\nassert not is_rotation('abc', 'acb')\nassert not is_rotation('abc', 'abcd')\nassert is_rotation('aa', 'aa')\nassert is_rotation('abcd', 'dabc')\nassert not is_rotation('a', '')"),
    ("knapsack", "Write a Python function `knapsack(items: list, cap: int) -> int` where items is a list of (weight, value) pairs with positive integer weights. Return the largest total value of a subset whose total weight is at most cap (each item used at most once).",
     "def knapsack(items, cap):\n    best = [0] * (cap + 1)\n    for w, v in items:\n        for c in range(cap, w - 1, -1):\n            best[c] = max(best[c], best[c - w] + v)\n    return best[cap]",
     "assert knapsack([], 10) == 0\nassert knapsack([(5, 10)], 4) == 0\nassert knapsack([(1, 1), (3, 4), (4, 5), (5, 7)], 7) == 9\nassert knapsack([(2, 3), (2, 3), (2, 3)], 4) == 6\nassert knapsack([(10, 60), (20, 100), (30, 120)], 50) == 220\nassert knapsack([(3, 5)], 3) == 5"),
    ("count_change", "Write a Python function `count_change(amount: int, coins: list) -> int` that returns the number of distinct ways to make amount from unlimited coins of the given positive denominations (order does not matter). There is exactly one way to make 0.",
     "def count_change(amount, coins):\n    ways = [1] + [0] * amount\n    for c in coins:\n        for a in range(c, amount + 1):\n            ways[a] += ways[a - c]\n    return ways[amount]",
     "assert count_change(0, [1, 2]) == 1\nassert count_change(5, [1, 2, 5]) == 4\nassert count_change(3, [2]) == 0\nassert count_change(10, [10]) == 1\nassert count_change(4, [1, 2, 3]) == 4\nassert count_change(7, []) == 0"),
    ("normalize_path", "Write a Python function `normalize_path(p: str) -> str` that simplifies an absolute Unix path: collapse repeated slashes, drop '.' parts, let '..' remove the previous part (never going above '/'), and drop a trailing slash. The root is '/'.",
     "def normalize_path(p):\n    st = []\n    for part in p.split('/'):\n        if part in ('', '.'):\n            continue\n        if part == '..':\n            if st:\n                st.pop()\n        else:\n            st.append(part)\n    return '/' + '/'.join(st)",
     "assert normalize_path('/') == '/'\nassert normalize_path('/a/./b/../../c/') == '/c'\nassert normalize_path('/../') == '/'\nassert normalize_path('/home//foo/') == '/home/foo'\nassert normalize_path('/a/b/c/..') == '/a/b'\nassert normalize_path('/...') == '/...'"),
    ("interleave", "Write a Python function `interleave(a: list, b: list) -> list` that alternates items of a and b starting with a; when one list runs out, the rest of the other is appended.",
     "def interleave(a, b):\n    out = []\n    for i in range(max(len(a), len(b))):\n        if i < len(a):\n            out.append(a[i])\n        if i < len(b):\n            out.append(b[i])\n    return out",
     "assert interleave([], []) == []\nassert interleave([1, 2, 3], ['a', 'b', 'c']) == [1, 'a', 2, 'b', 3, 'c']\nassert interleave([1], [2, 3, 4]) == [1, 2, 3, 4]\nassert interleave([1, 2, 3], []) == [1, 2, 3]\nassert interleave([], [9]) == [9]\nassert interleave([1, 3, 5, 7], [2]) == [1, 2, 3, 5, 7]"),
    ("histogram_bins", "Write a Python function `histogram(values: list, lo: float, hi: float, n: int) -> list` that counts values into n equal-width bins over [lo, hi). A value equal to hi goes into the last bin; values below lo or above hi are ignored. Return the list of n counts.",
     "def histogram(values, lo, hi, n):\n    counts = [0] * n\n    w = (hi - lo) / n\n    for v in values:\n        if v < lo or v > hi:\n            continue\n        i = min(int((v - lo) / w), n - 1)\n        counts[i] += 1\n    return counts",
     "assert histogram([], 0, 10, 2) == [0, 0]\nassert histogram([0, 1, 5, 9.9, 10], 0, 10, 2) == [2, 3]\nassert histogram([-1, 11], 0, 10, 5) == [0, 0, 0, 0, 0]\nassert histogram([2, 2, 2], 0, 4, 4) == [0, 0, 3, 0]\nassert histogram([0.5, 1.5, 2.5], 0, 3, 3) == [1, 1, 1]"),
    ("topo_sort", "Write a Python function `topo_sort(n: int, edges: list) -> list` for nodes 0..n-1 and directed edges (u, v) meaning u must come before v. Return a topological order, choosing the smallest available node at each step; return [] if there is a cycle.",
     "import heapq\ndef topo_sort(n, edges):\n    indeg = [0] * n\n    adj = [[] for _ in range(n)]\n    for u, v in edges:\n        adj[u].append(v)\n        indeg[v] += 1\n    h = [i for i in range(n) if indeg[i] == 0]\n    heapq.heapify(h)\n    out = []\n    while h:\n        u = heapq.heappop(h)\n        out.append(u)\n        for v in adj[u]:\n            indeg[v] -= 1\n            if indeg[v] == 0:\n                heapq.heappush(h, v)\n    return out if len(out) == n else []",
     "assert topo_sort(0, []) == []\nassert topo_sort(3, []) == [0, 1, 2]\nassert topo_sort(3, [(2, 0), (0, 1)]) == [2, 0, 1]\nassert topo_sort(2, [(0, 1), (1, 0)]) == []\nassert topo_sort(4, [(3, 1), (2, 1), (1, 0)]) == [2, 3, 1, 0]\nassert topo_sort(3, [(0, 2), (1, 2)]) == [0, 1, 2]"),
    ("moving_average", "Write a Python function `moving_average(xs: list, k: int) -> list` that returns the averages (floats) of every window of k consecutive values, in order. If k is larger than len(xs) return []. Raise ValueError if k < 1.",
     "def moving_average(xs, k):\n    if k < 1:\n        raise ValueError('k')\n    if k > len(xs):\n        return []\n    s = sum(xs[:k])\n    out = [s / k]\n    for i in range(k, len(xs)):\n        s += xs[i] - xs[i - k]\n        out.append(s / k)\n    return out",
     "assert moving_average([1, 2, 3, 4], 2) == [1.5, 2.5, 3.5]\nassert moving_average([5], 1) == [5.0]\nassert moving_average([1, 2], 3) == []\nassert moving_average([2, 4, 6], 3) == [4.0]\ntry:\n    moving_average([1], 0)\n    raise AssertionError('no error')\nexcept ValueError:\n    pass\nassert moving_average([0, 0, 3], 1) == [0.0, 0.0, 3.0]"),
    ("bits_set", "Write a Python function `bits_set(n: int) -> list` that returns the positions (0 = least significant) of the 1 bits of the non-negative integer n, in increasing order.",
     "def bits_set(n):\n    return [i for i in range(n.bit_length()) if n >> i & 1]",
     "assert bits_set(0) == []\nassert bits_set(1) == [0]\nassert bits_set(10) == [1, 3]\nassert bits_set(255) == list(range(8))\nassert bits_set(2 ** 40) == [40]\nassert bits_set(6) == [1, 2]"),
    ("wrap_text", "Write a Python function `wrap(text: str, width: int) -> list` that greedily wraps the words of text (split on whitespace) into lines of at most width characters, words separated by single spaces. A word longer than width goes on its own line unbroken. Empty or blank text gives [].",
     "def wrap(text, width):\n    lines, cur = [], ''\n    for w in text.split():\n        if not cur:\n            cur = w\n        elif len(cur) + 1 + len(w) <= width:\n            cur += ' ' + w\n        else:\n            lines.append(cur)\n            cur = w\n    if cur:\n        lines.append(cur)\n    return lines",
     "assert wrap('', 5) == []\nassert wrap('   ', 5) == []\nassert wrap('the quick brown fox', 10) == ['the quick', 'brown fox']\nassert wrap('a b c', 3) == ['a b', 'c']\nassert wrap('extraordinary day', 5) == ['extraordinary', 'day']\nassert wrap('one two', 7) == ['one two']"),
    ("luhn_valid", "Write a Python function `luhn_valid(number: str) -> bool` that checks a card number with the Luhn algorithm. Spaces are ignored; any other non-digit character, or fewer than two digits, makes it invalid.",
     "def luhn_valid(number):\n    s = number.replace(' ', '')\n    if len(s) < 2 or not s.isdigit():\n        return False\n    total = 0\n    for i, c in enumerate(reversed(s)):\n        d = int(c)\n        if i % 2 == 1:\n            d *= 2\n            if d > 9:\n                d -= 9\n        total += d\n    return total % 10 == 0",
     "assert luhn_valid('4539 3195 0343 6467')\nassert not luhn_valid('8273 1232 7352 0569')\nassert not luhn_valid('0')\nassert luhn_valid('0 0')\nassert not luhn_valid('059a')\nassert luhn_valid('79927398713')\nassert not luhn_valid('79927398710')"),
    ("tally_votes", "Write a Python function `winner(ballots: list) -> str | None` that returns the name with the most votes in a list of names. A tie for first place, or an empty list, returns None.",
     "def winner(ballots):\n    c = {}\n    for b in ballots:\n        c[b] = c.get(b, 0) + 1\n    if not c:\n        return None\n    top = max(c.values())\n    best = [k for k, v in c.items() if v == top]\n    return best[0] if len(best) == 1 else None",
     "assert winner([]) is None\nassert winner(['a']) == 'a'\nassert winner(['a', 'b', 'a']) == 'a'\nassert winner(['a', 'b']) is None\nassert winner(['x', 'y', 'y', 'x', 'z']) is None\nassert winner(['q', 'q', 'r', 'r', 'r']) == 'r'"),
]

# Functions for the test-writing area: the model writes tests; its tests must pass the reference and fail on
# the buggy versions (mutants of the reference that fail the hidden tests below).
TESTWRITE = [
    ("clamp", "def clamp(x, lo, hi):\n    \"\"\"Returns x limited to the closed range [lo, hi] (lo <= hi).\"\"\"\n    if x < lo:\n        return lo\n    if x > hi:\n        return hi\n    return x",
     "assert clamp(5, 0, 10) == 5\nassert clamp(-1, 0, 10) == 0\nassert clamp(11, 0, 10) == 10\nassert clamp(0, 0, 10) == 0\nassert clamp(10, 0, 10) == 10\nassert clamp(3, 3, 3) == 3", ['def clamp(x, lo, hi):\n    return max(lo, min(x, hi - 1))']),
    ("count_vowels", "def count_vowels(s):\n    \"\"\"Counts the vowels a, e, i, o, u in s, case-insensitively.\"\"\"\n    return sum(1 for c in s.lower() if c in 'aeiou')",
     "assert count_vowels('') == 0\nassert count_vowels('Hello') == 2\nassert count_vowels('AEIOU') == 5\nassert count_vowels('xyz') == 0\nassert count_vowels('banana') == 3", ["def count_vowels(s):\n    return sum(1 for c in s.lower() if c in 'aeio')", "def count_vowels(s):\n    return sum(1 for c in s if c in 'aeiou')", "def count_vowels(s):\n    return sum(1 for c in s.lower() if c in 'aeiouy')"]),
    ("fizzbuzz_word", "def fizzbuzz_word(n):\n    \"\"\"'FizzBuzz' if n is divisible by 15, 'Fizz' by 3, 'Buzz' by 5, else str(n).\"\"\"\n    if n % 15 == 0:\n        return 'FizzBuzz'\n    if n % 3 == 0:\n        return 'Fizz'\n    if n % 5 == 0:\n        return 'Buzz'\n    return str(n)",
     "assert fizzbuzz_word(1) == '1'\nassert fizzbuzz_word(3) == 'Fizz'\nassert fizzbuzz_word(5) == 'Buzz'\nassert fizzbuzz_word(15) == 'FizzBuzz'\nassert fizzbuzz_word(30) == 'FizzBuzz'\nassert fizzbuzz_word(7) == '7'\nassert fizzbuzz_word(9) == 'Fizz'\nassert fizzbuzz_word(10) == 'Buzz'"),
    ("is_leap", "def is_leap(year):\n    \"\"\"Gregorian leap year: divisible by 4, except centuries not divisible by 400.\"\"\"\n    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)",
     "assert is_leap(2024)\nassert not is_leap(2023)\nassert not is_leap(1900)\nassert is_leap(2000)\nassert is_leap(1996)\nassert not is_leap(2100)"),
    ("sum_digits", "def sum_digits(n):\n    \"\"\"Sum of the decimal digits of the integer n (the sign is ignored).\"\"\"\n    n = abs(n)\n    total = 0\n    while n > 0:\n        total += n % 10\n        n //= 10\n    return total",
     "assert sum_digits(0) == 0\nassert sum_digits(123) == 6\nassert sum_digits(-45) == 9\nassert sum_digits(9) == 9\nassert sum_digits(1001) == 2\nassert sum_digits(99999) == 45"),
    ("grade", "def grade(score):\n    \"\"\"Letter grade for a score 0-100: 90+ A, 80+ B, 70+ C, 60+ D, else F.\"\"\"\n    if score >= 90:\n        return 'A'\n    if score >= 80:\n        return 'B'\n    if score >= 70:\n        return 'C'\n    if score >= 60:\n        return 'D'\n    return 'F'",
     "assert grade(100) == 'A'\nassert grade(90) == 'A'\nassert grade(89) == 'B'\nassert grade(80) == 'B'\nassert grade(79) == 'C'\nassert grade(70) == 'C'\nassert grade(60) == 'D'\nassert grade(59) == 'F'\nassert grade(0) == 'F'"),
    ("factorial", "def factorial(n):\n    \"\"\"n! for n >= 0.\"\"\"\n    out = 1\n    for i in range(2, n + 1):\n        out *= i\n    return out",
     "assert factorial(0) == 1\nassert factorial(1) == 1\nassert factorial(2) == 2\nassert factorial(5) == 120\nassert factorial(10) == 3628800"),
    ("triangle_kind", "def triangle_kind(a, b, c):\n    \"\"\"'invalid' if the sides cannot form a triangle (strict triangle inequality, positive sides), else\n    'equilateral', 'isosceles' or 'scalene'.\"\"\"\n    if a <= 0 or b <= 0 or c <= 0 or a + b <= c or a + c <= b or b + c <= a:\n        return 'invalid'\n    if a == b == c:\n        return 'equilateral'\n    if a == b or b == c or a == c:\n        return 'isosceles'\n    return 'scalene'",
     "assert triangle_kind(3, 3, 3) == 'equilateral'\nassert triangle_kind(3, 3, 5) == 'isosceles'\nassert triangle_kind(5, 3, 3) == 'isosceles'\nassert triangle_kind(3, 5, 3) == 'isosceles'\nassert triangle_kind(3, 4, 5) == 'scalene'\nassert triangle_kind(1, 2, 3) == 'invalid'\nassert triangle_kind(0, 1, 1) == 'invalid'\nassert triangle_kind(1, 10, 2) == 'invalid'"),
    ("reverse_words", "def reverse_words(s):\n    \"\"\"The words of s (split on whitespace) in reverse order, joined by single spaces.\"\"\"\n    return ' '.join(reversed(s.split()))",
     "assert reverse_words('') == ''\nassert reverse_words('a') == 'a'\nassert reverse_words('hello world') == 'world hello'\nassert reverse_words('  a  b c ') == 'c b a'\nassert reverse_words('b a c') == 'c a b'", ["def reverse_words(s):\n    return ' '.join(reversed(s.split(' ')))", 'def reverse_words(s):\n    return s[::-1]', "def reverse_words(s):\n    return ' '.join(sorted(s.split(), reverse=True))"]),
    ("count_inversions", "def count_inversions(xs):\n    \"\"\"Number of pairs i < j with xs[i] > xs[j].\"\"\"\n    n = 0\n    for i in range(len(xs)):\n        for j in range(i + 1, len(xs)):\n            if xs[i] > xs[j]:\n                n += 1\n    return n",
     "assert count_inversions([]) == 0\nassert count_inversions([1, 2, 3]) == 0\nassert count_inversions([3, 2, 1]) == 3\nassert count_inversions([2, 2]) == 0\nassert count_inversions([1, 3, 2, 4]) == 1\nassert count_inversions([4, 1, 3, 2]) == 4"),
    ("percent_change", "def percent_change(old, new):\n    \"\"\"Change from old to new in percent, rounded to 2 decimals; None if old is 0.\"\"\"\n    if old == 0:\n        return None\n    return round((new - old) / old * 100, 2)",
     "assert percent_change(0, 5) is None\nassert percent_change(100, 150) == 50.0\nassert percent_change(200, 100) == -50.0\nassert percent_change(3, 4) == 33.33\nassert percent_change(10, 10) == 0.0\nassert percent_change(-10, -5) == -50.0"),
    ("capitalize_words", "def capitalize_words(s):\n    \"\"\"Uppercases the first letter of every space-separated word and lowercases the rest.\"\"\"\n    return ' '.join(w[:1].upper() + w[1:].lower() for w in s.split(' '))",
     "assert capitalize_words('') == ''\nassert capitalize_words('hello world') == 'Hello World'\nassert capitalize_words('hELLO') == 'Hello'\nassert capitalize_words('a  b') == 'A  B'\nassert capitalize_words('x') == 'X'"),
    ("running_max", "def running_max(xs):\n    \"\"\"List whose i-th item is max(xs[:i+1]).\"\"\"\n    out = []\n    for x in xs:\n        out.append(x if not out or x > out[-1] else out[-1])\n    return out",
     "assert running_max([]) == []\nassert running_max([1, 3, 2, 5, 4]) == [1, 3, 3, 5, 5]\nassert running_max([5, 4, 3]) == [5, 5, 5]\nassert running_max([-2, -1]) == [-2, -1]\nassert running_max([2, 2, 1]) == [2, 2, 2]"),
    ("bmi_category", "def bmi_category(weight_kg, height_m):\n    \"\"\"BMI = weight / height^2; 'under' below 18.5, 'normal' below 25, 'over' below 30, else 'obese'.\"\"\"\n    bmi = weight_kg / height_m ** 2\n    if bmi < 18.5:\n        return 'under'\n    if bmi < 25:\n        return 'normal'\n    if bmi < 30:\n        return 'over'\n    return 'obese'",
     "assert bmi_category(50, 1.8) == 'under'\nassert bmi_category(70, 1.75) == 'normal'\nassert bmi_category(85, 1.75) == 'over'\nassert bmi_category(100, 1.7) == 'obese'\nassert bmi_category(18.5, 1.0) == 'normal'\nassert bmi_category(25, 1.0) == 'over'\nassert bmi_category(30, 1.0) == 'obese'"),
    ("hamming", "def hamming(a, b):\n    \"\"\"Number of positions where equal-length strings differ; raises ValueError for different lengths.\"\"\"\n    if len(a) != len(b):\n        raise ValueError('lengths differ')\n    return sum(1 for x, y in zip(a, b) if x != y)",
     "assert hamming('', '') == 0\nassert hamming('abc', 'abc') == 0\nassert hamming('abc', 'abd') == 1\nassert hamming('karolin', 'kathrin') == 3\ntry:\n    hamming('a', 'ab')\n    raise AssertionError('no error')\nexcept ValueError:\n    pass"),
    ("next_weekday", "def next_weekday(day, n):\n    \"\"\"Day index (0 = Monday .. 6 = Sunday) that is n days after day; n may be negative.\"\"\"\n    return (day + n) % 7",
     "assert next_weekday(0, 0) == 0\nassert next_weekday(0, 1) == 1\nassert next_weekday(6, 1) == 0\nassert next_weekday(2, 14) == 2\nassert next_weekday(0, -1) == 6\nassert next_weekday(3, 10) == 6"),
    ("pairs_with_sum", "def pairs_with_sum(xs, target):\n    \"\"\"Number of index pairs i < j with xs[i] + xs[j] == target.\"\"\"\n    count = 0\n    for i in range(len(xs)):\n        for j in range(i + 1, len(xs)):\n            if xs[i] + xs[j] == target:\n                count += 1\n    return count",
     "assert pairs_with_sum([], 0) == 0\nassert pairs_with_sum([1, 2, 3, 4], 5) == 2\nassert pairs_with_sum([2, 2, 2], 4) == 3\nassert pairs_with_sum([1, 1], 3) == 0\nassert pairs_with_sum([0, 0], 0) == 1\nassert pairs_with_sum([-1, 6, 5], 5) == 1"),
    ("shipping_cost", "def shipping_cost(weight):\n    \"\"\"5.0 up to 1 kg, plus 2.5 for each started kilogram above 1; raises ValueError for weight <= 0.\"\"\"\n    if weight <= 0:\n        raise ValueError('weight')\n    extra = 0\n    w = weight - 1\n    while w > 0:\n        extra += 1\n        w -= 1\n    return 5.0 + 2.5 * extra",
     "assert shipping_cost(0.5) == 5.0\nassert shipping_cost(1) == 5.0\nassert shipping_cost(1.2) == 7.5\nassert shipping_cost(2) == 7.5\nassert shipping_cost(3.5) == 12.5\ntry:\n    shipping_cost(0)\n    raise AssertionError('no error')\nexcept ValueError:\n    pass"),
    ("tax", "def tax(income):\n    \"\"\"Progressive tax: 0% up to 10000, 20% on the part between 10000 and 40000, 40% above 40000.\"\"\"\n    t = 0.0\n    if income > 40000:\n        t += (income - 40000) * 0.4\n        income = 40000\n    if income > 10000:\n        t += (income - 10000) * 0.2\n    return t",
     "assert tax(0) == 0\nassert tax(10000) == 0\nassert tax(20000) == 2000\nassert tax(40000) == 6000\nassert tax(50000) == 10000\nassert tax(10001) == 0.2 * 1"),
    ("is_sorted", "def is_sorted(xs, descending=False):\n    \"\"\"True if xs is in non-decreasing order (non-increasing when descending).\"\"\"\n    for i in range(len(xs) - 1):\n        if descending and xs[i] < xs[i + 1]:\n            return False\n        if not descending and xs[i] > xs[i + 1]:\n            return False\n    return True",
     "assert is_sorted([])\nassert is_sorted([1, 2, 2, 3])\nassert not is_sorted([2, 1])\nassert is_sorted([3, 2, 2], descending=True)\nassert not is_sorted([1, 2], descending=True)\nassert is_sorted([5])"),
    ("mask_email", "def mask_email(email):\n    \"\"\"Keeps the first character of the local part and the domain, replacing the rest of the local part\n    with '*': 'alice@x.org' -> 'a****@x.org'. Returns None if there is not exactly one '@' or a part is empty.\"\"\"\n    if email.count('@') != 1:\n        return None\n    local, domain = email.split('@')\n    if not local or not domain:\n        return None\n    return local[0] + '*' * (len(local) - 1) + '@' + domain",
     "assert mask_email('alice@x.org') == 'a****@x.org'\nassert mask_email('b@y.com') == 'b@y.com'\nassert mask_email('nobody') is None\nassert mask_email('a@b@c') is None\nassert mask_email('@x.org') is None\nassert mask_email('ab@') is None\nassert mask_email('jo@z') == 'j*@z'"),
    ("collatz_steps", "def collatz_steps(n):\n    \"\"\"Steps for n >= 1 to reach 1: n -> n/2 if even, else 3n + 1.\"\"\"\n    steps = 0\n    while n != 1:\n        n = n // 2 if n % 2 == 0 else 3 * n + 1\n        steps += 1\n    return steps",
     "assert collatz_steps(1) == 0\nassert collatz_steps(2) == 1\nassert collatz_steps(3) == 7\nassert collatz_steps(6) == 8\nassert collatz_steps(27) == 111"),
    ("parse_kv", "def parse_kv(s):\n    \"\"\"Parses 'a=1;b=2' into {'a': '1', 'b': '2'}; empty segments are skipped, a segment without '='\n    maps the key to '', and later keys override earlier ones.\"\"\"\n    out = {}\n    for seg in s.split(';'):\n        if not seg:\n            continue\n        k, _, v = seg.partition('=')\n        out[k] = v\n    return out",
     "assert parse_kv('') == {}\nassert parse_kv('a=1;b=2') == {'a': '1', 'b': '2'}\nassert parse_kv('a=1;;b') == {'a': '1', 'b': ''}\nassert parse_kv('a=1;a=3') == {'a': '3'}\nassert parse_kv('x=y=z') == {'x': 'y=z'}", ["def parse_kv(s):\n    out = {}\n    for seg in s.split(';'):\n        if '=' in seg:\n            k, _, v = seg.partition('=')\n            out[k] = v\n    return out", "def parse_kv(s):\n    out = {}\n    for seg in s.split(';'):\n        if seg:\n            k, _, v = seg.partition('=')\n            out.setdefault(k, v)\n    return out", "def parse_kv(s):\n    out = {}\n    for seg in s.split(';'):\n        if seg:\n            parts = seg.split('=')\n            out[parts[0]] = parts[-1] if len(parts) > 1 else ''\n    return out"]),
    ("digits_to_words", "def digits_to_words(s):\n    \"\"\"Replaces every digit in s by its English name followed by nothing: '2a' -> 'twoa'.\"\"\"\n    names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']\n    return ''.join(names[int(c)] if c.isdigit() else c for c in s)",
     "assert digits_to_words('') == ''\nassert digits_to_words('2a') == 'twoa'\nassert digits_to_words('09') == 'zeronine'\nassert digits_to_words('abc') == 'abc'\nassert digits_to_words('7 8') == 'seven eight'\nassert digits_to_words('1') == 'one'", ["def digits_to_words(s):\n    names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']\n    return ''.join(names[int(c)] + ' ' if c.isdigit() else c for c in s)", "def digits_to_words(s):\n    names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']\n    return ''.join(names[int(c)] if c.isdigit() and c != '0' else c for c in s)", "def digits_to_words(s):\n    names = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'zero']\n    return ''.join(names[int(c)] if c.isdigit() else c for c in s)"]),
    ("power_set_size", "def subsets_with_sum(xs, target):\n    \"\"\"Number of subsets (by position) of xs whose sum is target; the empty subset sums to 0.\"\"\"\n    count = 0\n    n = len(xs)\n    for mask in range(1 << n):\n        if sum(xs[i] for i in range(n) if mask >> i & 1) == target:\n            count += 1\n    return count",
     "assert subsets_with_sum([], 0) == 1\nassert subsets_with_sum([], 1) == 0\nassert subsets_with_sum([1, 2, 3], 3) == 2\nassert subsets_with_sum([1, 1, 1], 2) == 3\nassert subsets_with_sum([5], 5) == 1\nassert subsets_with_sum([2, 4], 7) == 0"),
    ("temperature", "def to_fahrenheit(c):\n    \"\"\"Celsius to Fahrenheit, rounded to one decimal.\"\"\"\n    return round(c * 9 / 5 + 32, 1)",
     "assert to_fahrenheit(0) == 32.0\nassert to_fahrenheit(100) == 212.0\nassert to_fahrenheit(-40) == -40.0\nassert to_fahrenheit(37) == 98.6\nassert to_fahrenheit(21.5) == 70.7"),
    ("longest_word", "def longest_word(s):\n    \"\"\"The longest whitespace-separated word of s; the first one on ties; '' for no words.\"\"\"\n    best = ''\n    for w in s.split():\n        if len(w) > len(best):\n            best = w\n    return best",
     "assert longest_word('') == ''\nassert longest_word('a bb ccc') == 'ccc'\nassert longest_word('aa bb') == 'aa'\nassert longest_word('  one  ') == 'one'\nassert longest_word('xyz ab abcd') == 'abcd'", ["def longest_word(s):\n    best = ''\n    for w in s.split():\n        if len(w) >= len(best):\n            best = w\n    return best"]),
    ("bank_balance", "def apply_transactions(balance, txs):\n    \"\"\"Applies amounts in order; a withdrawal (negative) that would make the balance negative is skipped.\n    Returns (final balance, number of skipped transactions).\"\"\"\n    skipped = 0\n    for t in txs:\n        if balance + t < 0:\n            skipped += 1\n        else:\n            balance += t\n    return balance, skipped",
     "assert apply_transactions(0, []) == (0, 0)\nassert apply_transactions(10, [5, -3]) == (12, 0)\nassert apply_transactions(10, [-11]) == (10, 1)\nassert apply_transactions(10, [-10]) == (0, 0)\nassert apply_transactions(5, [-6, 2, -6]) == (1, 1)\nassert apply_transactions(0, [-1, -1, 3]) == (3, 2)"),
    ("nth_fib", "def nth_fib(n):\n    \"\"\"Fibonacci number with fib(0) = 0, fib(1) = 1.\"\"\"\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a",
     "assert nth_fib(0) == 0\nassert nth_fib(1) == 1\nassert nth_fib(2) == 1\nassert nth_fib(10) == 55\nassert nth_fib(20) == 6765"),
    ("bucket_age", "def age_group(age):\n    \"\"\"'child' for 0-12, 'teen' for 13-19, 'adult' for 20-64, 'senior' for 65 and over; ValueError below 0.\"\"\"\n    if age < 0:\n        raise ValueError('age')\n    if age <= 12:\n        return 'child'\n    if age <= 19:\n        return 'teen'\n    if age <= 64:\n        return 'adult'\n    return 'senior'",
     "assert age_group(0) == 'child'\nassert age_group(12) == 'child'\nassert age_group(13) == 'teen'\nassert age_group(19) == 'teen'\nassert age_group(20) == 'adult'\nassert age_group(64) == 'adult'\nassert age_group(65) == 'senior'\ntry:\n    age_group(-1)\n    raise AssertionError('no error')\nexcept ValueError:\n    pass"),
    ("count_words_longer", "def count_longer(words, n):\n    \"\"\"Number of words with more than n characters.\"\"\"\n    return sum(1 for w in words if len(w) > n)",
     "assert count_longer([], 1) == 0\nassert count_longer(['a', 'bb', 'ccc'], 1) == 2\nassert count_longer(['a', 'bb', 'ccc'], 2) == 1\nassert count_longer(['abc'], 3) == 0\nassert count_longer(['', 'x'], 0) == 1", ['def count_longer(words, n):\n    return sum(1 for w in words if len(w) >= n)']),
    ("safe_divide", "def safe_divide(a, b, default=0):\n    \"\"\"a / b, or default when b is 0.\"\"\"\n    if b == 0:\n        return default\n    return a / b",
     "assert safe_divide(6, 3) == 2\nassert safe_divide(1, 0) == 0\nassert safe_divide(1, 0, default=None) is None\nassert safe_divide(-9, 3) == -3\nassert safe_divide(7, 2) == 3.5\nassert safe_divide(0, 5) == 0"),
    ("vat_price", "def gross_price(net, rate_percent, discount_percent=0):\n    \"\"\"Price after a discount on the net price, then VAT, rounded to 2 decimals.\"\"\"\n    discounted = net * (1 - discount_percent / 100)\n    return round(discounted * (1 + rate_percent / 100), 2)",
     "assert gross_price(100, 20) == 120.0\nassert gross_price(100, 20, 10) == 108.0\nassert gross_price(0, 20) == 0.0\nassert gross_price(50, 0, 50) == 25.0\nassert gross_price(19.99, 7) == 21.39"),
    ("index_of_max", "def index_of_max(xs):\n    \"\"\"Index of the largest item (the first one on ties), or -1 for an empty list.\"\"\"\n    if not xs:\n        return -1\n    best = 0\n    for i in range(1, len(xs)):\n        if xs[i] > xs[best]:\n            best = i\n    return best",
     "assert index_of_max([]) == -1\nassert index_of_max([7]) == 0\nassert index_of_max([1, 3, 2]) == 1\nassert index_of_max([3, 3]) == 0\nassert index_of_max([1, 2, 5]) == 2\nassert index_of_max([-1, -5]) == 0"),
    ("strip_comments", "def strip_comments(lines):\n    \"\"\"Removes everything from '#' to the end of each line, strips trailing spaces, and drops lines that\n    become empty.\"\"\"\n    out = []\n    for line in lines:\n        line = line.split('#', 1)[0].rstrip()\n        if line:\n            out.append(line)\n    return out",
     "assert strip_comments([]) == []\nassert strip_comments(['a = 1  # set a', '# only', '', 'b']) == ['a = 1', 'b']\nassert strip_comments(['  x  ']) == ['  x']\nassert strip_comments(['#']) == []\nassert strip_comments(['c # d # e']) == ['c']", ["def strip_comments(lines):\n    out = []\n    for line in lines:\n        line = line.split('#', 1)[0].strip()\n        if line:\n            out.append(line)\n    return out"]),
    ("ladder_score", "def score_round(hits, misses):\n    \"\"\"10 points per hit, minus 3 per miss, plus a 25-point bonus for 5 or more hits with no misses;\n    never below 0.\"\"\"\n    s = 10 * hits - 3 * misses\n    if hits >= 5 and misses == 0:\n        s += 25\n    return max(s, 0)",
     "assert score_round(0, 0) == 0\nassert score_round(1, 0) == 10\nassert score_round(5, 0) == 75\nassert score_round(4, 0) == 40\nassert score_round(5, 1) == 47\nassert score_round(0, 2) == 0\nassert score_round(2, 3) == 11"),
    ("seconds_to_hms", "def to_hms(seconds):\n    \"\"\"Formats a non-negative number of seconds as 'H:MM:SS'.\"\"\"\n    h = seconds // 3600\n    m = seconds % 3600 // 60\n    s = seconds % 60\n    return f'{h}:{m:02d}:{s:02d}'",
     "assert to_hms(0) == '0:00:00'\nassert to_hms(59) == '0:00:59'\nassert to_hms(60) == '0:01:00'\nassert to_hms(3600) == '1:00:00'\nassert to_hms(3661) == '1:01:01'\nassert to_hms(86399) == '23:59:59'\nassert to_hms(90000) == '25:00:00'"),
    ("dosage", "def daily_doses(weight_kg, mg_per_kg, max_mg):\n    \"\"\"Dose in mg: weight times mg_per_kg, capped at max_mg; 0 for a non-positive weight.\"\"\"\n    if weight_kg <= 0:\n        return 0\n    return min(weight_kg * mg_per_kg, max_mg)",
     "assert daily_doses(0, 10, 500) == 0\nassert daily_doses(-3, 10, 500) == 0\nassert daily_doses(20, 10, 500) == 200\nassert daily_doses(60, 10, 500) == 500\nassert daily_doses(50, 10, 500) == 500\nassert daily_doses(1, 1, 1) == 1"),
    ("chunk_sum", "def chunk_sums(xs, k):\n    \"\"\"Sums of consecutive chunks of k items; the last chunk may be shorter.\"\"\"\n    return [sum(xs[i:i + k]) for i in range(0, len(xs), k)]",
     "assert chunk_sums([], 2) == []\nassert chunk_sums([1, 2, 3, 4, 5], 2) == [3, 7, 5]\nassert chunk_sums([1, 2, 3], 3) == [6]\nassert chunk_sums([4], 1) == [4]\nassert chunk_sums([1, 1, 1, 1], 3) == [3, 1]", ['def chunk_sums(xs, k):\n    return [sum(xs[i:i + k]) for i in range(0, len(xs) - k + 1, k)]']),
    ("rle_decode", "def rle_decode(pairs):\n    \"\"\"Expands [(char, count), ...] into a string; counts of 0 or less add nothing.\"\"\"\n    return ''.join(c * n for c, n in pairs if n > 0)",
     "assert rle_decode([]) == ''\nassert rle_decode([('a', 3), ('b', 1)]) == 'aaab'\nassert rle_decode([('x', 0)]) == ''\nassert rle_decode([('x', -2), ('y', 2)]) == 'yy'\nassert rle_decode([('z', 1)]) == 'z'", ["def rle_decode(pairs):\n    return ''.join(c * abs(n) for c, n in pairs)"]),
]

MATH_TEMPLATES = [
    ("A shop sells pencils at {a} cents each and erasers at {b} cents each. Mia buys {c} pencils and {d} erasers and pays with a {e}-dollar note. How many cents of change does she get?",
     lambda a, b, c, d, e: e * 100 - (a * c + b * d), dict(a=(15, 45), b=(30, 80), c=(3, 9), d=(2, 5), e=(10, 20))),
    ("A train travels {a} km at {b} km/h and then {c} km at {d} km/h. How many minutes does the whole trip take?",
     lambda a, b, c, d: (a / b + c / d) * 60, dict(a=(60, 180, 30), b=(60, 90, 30), c=(30, 120, 30), d=(30, 60, 30))),
    ("A rectangle has a perimeter of {p} cm and one side of {a} cm. What is its area in square centimetres?",
     lambda p, a: a * (p / 2 - a), dict(p=(40, 80, 4), a=(5, 12))),
    ("The average of {n} numbers is {m}. When one more number is added the average becomes {k}. What number was added?",
     lambda n, m, k: k * (n + 1) - n * m, dict(n=(4, 9), m=(10, 30), k=(11, 35))),
    ("A tank holds {v} litres. A pipe fills it at {f} litres per minute while a leak drains {d} litres per minute. Starting empty, how many minutes until it is full?",
     lambda v, f, d: v / (f - d), dict(v=(120, 600, 60), f=(8, 15), d=(2, 5))),
    ("What is the sum of all multiples of {a} or {b} that are less than {n}?",
     lambda a, b, n: sum(x for x in range(n) if x % a == 0 or x % b == 0), dict(a=(3, 4), b=(5, 7), n=(50, 200, 10))),
    ("A price of {p} dollars is raised by {u} percent and then lowered by {d} percent. What is the final price in dollars? Round to two decimals.",
     lambda p, u, d: round(p * (1 + u / 100) * (1 - d / 100), 2), dict(p=(40, 200, 20), u=(10, 30, 5), d=(10, 30, 5))),
    ("How many integers from 1 to {n} inclusive are divisible by neither {a} nor {b}?",
     lambda n, a, b: sum(1 for x in range(1, n + 1) if x % a and x % b), dict(n=(100, 500, 50), a=(2, 3), b=(5, 7))),
    ("Solve for x: {a}x + {b} = {c}x - {d}.",
     lambda a, b, c, d: (b + d) / (c - a), dict(a=(2, 5), b=(3, 20), c=(7, 12), d=(1, 15))),
    ("A recipe for {s} servings needs {f} grams of flour. How many grams of flour are needed for {t} servings?",
     lambda s, f, t: f * t / s, dict(s=(2, 6, 2), f=(150, 450, 50), t=(3, 15, 3))),
    ("Sam is {a} years older than Kim. In {y} years the sum of their ages will be {s}. How old is Kim now?",
     lambda a, y, s: (s - 2 * y - a) / 2, dict(a=(2, 10, 2), y=(3, 8), s=(40, 80, 2))),
    ("A bag has {r} red, {g} green and {b} blue marbles. Two marbles are drawn without replacement. What is the probability that both are red? Give the answer as a decimal rounded to four places.",
     lambda r, g, b: round(r * (r - 1) / ((r + g + b) * (r + g + b - 1)), 4), dict(r=(3, 8), g=(2, 6), b=(2, 6))),
    ("What is the remainder when {a}^{b} is divided by {m}?",
     lambda a, b, m: pow(a, b, m), dict(a=(2, 9), b=(10, 40), m=(7, 13))),
    ("Workers paint a fence: Ana alone takes {a} hours and Ben alone takes {b} hours. How many minutes do they take working together?",
     lambda a, b: 60 * a * b / (a + b), dict(a=(2, 6), b=(3, 12, 3))),
    ("A savings account starts with {p} dollars and earns {r} percent interest compounded once a year. How many dollars are in it after {n} years? Round to two decimals.",
     lambda p, r, n: round(p * (1 + r / 100) ** n, 2), dict(p=(500, 2000, 250), r=(2, 6), n=(2, 5))),
    ("An arithmetic sequence starts {a}, {a2}, ... with a constant difference. What is the sum of its first {n} terms?",
     lambda a, a2, n: n * (2 * a + (n - 1) * (a2 - a)) / 2, dict(a=(1, 9), a2=(10, 20), n=(10, 30, 5))),
    ("A car uses {c} litres of fuel per 100 km. Fuel costs {p} cents per litre. How many dollars does fuel for a {d} km trip cost? Round to two decimals.",
     lambda c, p, d: round(c * d / 100 * p / 100, 2), dict(c=(5, 9), p=(150, 190, 10), d=(120, 480, 60))),
    ("How many diagonals does a convex polygon with {n} sides have?",
     lambda n: n * (n - 3) / 2, dict(n=(5, 30))),
    ("A class has {b} boys and {g} girls. {pb} percent of the boys and {pg} percent of the girls passed a test. What percent of the whole class passed? Round to one decimal.",
     lambda b, g, pb, pg: round((b * pb + g * pg) / (b + g), 1), dict(b=(10, 20), g=(10, 20), pb=(50, 90, 10), pg=(50, 90, 10))),
    ("What is the least common multiple of {a}, {b} and {c}?",
     lambda a, b, c: _lcm(_lcm(a, b), c), dict(a=(4, 12), b=(6, 15), c=(8, 20))),
]


def _lcm(a, b):
    import math
    return a * b // math.gcd(a, b)


INSTR_TOPICS = ["why people keep houseplants", "how a bicycle gear works", "the water cycle", "why bread rises",
                "how to plan a weekly budget", "what makes a good password", "how bees make honey",
                "the history of the printing press", "why the sky looks blue", "how to start running",
                "what a compiler does", "how tides happen", "why sleep matters", "how to care for a cast-iron pan",
                "what composting is", "how a library catalog helps readers", "why maps use projections",
                "how vaccines train the immune system", "what makes a city walkable", "how solar panels make power",
                "why we have leap years", "how to brew tea", "what a spreadsheet is good for", "how owls hunt at night",
                "the rules of chess in brief", "how to write a thank-you note", "why rivers bend",
                "how a refrigerator keeps food cold", "what recycling plastic involves", "how clouds form",
                "how to prepare for a job interview", "what a museum curator does", "why cats purr",
                "how to keep a houseplant alive", "how a lighthouse works", "what a balanced diet is",
                "how trains switch tracks", "why music helps people focus", "how to pack for a trip",
                "what an earthquake is"]

INSTR_SPECS = [
    ("Write a short paragraph about {t}. Use only lowercase letters, and do not use any commas.",
     [{"id": "change_case:all_lowercase"}, {"id": "punctuation:no_comma"}]),
    ("Explain {t} in exactly 3 bullet points using markdown '* ' bullets. Write nothing else.",
     [{"id": "detectable_format:number_bullet_lists", "kwargs": {"num_bullets": 3}}]),
    ("Write about {t} in fewer than 60 words.",
     [{"id": "length_constraints:number_words", "kwargs": {"relation": "less than", "num_words": 60}}]),
    ("Describe {t} in at least 120 words.",
     [{"id": "length_constraints:number_words", "kwargs": {"relation": "at least", "num_words": 120}}]),
    ("Give a title wrapped in double angular brackets, like <<my title>>, and then two sentences about {t}.",
     [{"id": "detectable_format:title"}]),
    ("Write about {t}. End your response with the exact phrase 'Is there anything else I can help with?' and no other words after it.",
     [{"id": "startend:end_checker", "kwargs": {"end_phrase": "Is there anything else I can help with?"}}]),
    ("Write a short note about {t}. At the end, add a postscript starting with P.S.",
     [{"id": "detectable_content:postscript", "kwargs": {"postscript_marker": "P.S."}}]),
    ("Write exactly 2 paragraphs about {t}. Separate the paragraphs with the markdown divider ***.",
     [{"id": "length_constraints:number_paragraphs", "kwargs": {"num_paragraphs": 2}}]),
    ("Return a JSON object describing {t}, with keys \"topic\" and \"summary\". Output only valid JSON.",
     [{"id": "detectable_format:json_format"}]),
    ("Write your entire answer about {t} in English and in capital letters only.",
     [{"id": "change_case:all_capital"}]),
    ("Wrap your entire response about {t} in double quotation marks.",
     [{"id": "startend:quotation"}]),
    ("Write about {t}. Highlight at least 2 sections with markdown, for example *highlighted section*.",
     [{"id": "detectable_format:number_highlighted_sections", "kwargs": {"num_highlights": 2}}]),
    ("Write a template letter about {t} that contains at least 3 placeholders in square brackets, such as [name].",
     [{"id": "detectable_content:number_placeholders", "kwargs": {"num_placeholders": 3}}]),
    ("Explain {t} without using the words 'very', 'really' or 'just'.",
     [{"id": "keywords:forbidden_words", "kwargs": {"forbidden_words": ["very", "really", "just"]}}]),
    ("Write about {t} and include the keywords 'simple' and 'daily'.",
     [{"id": "keywords:existence", "kwargs": {"keywords": ["simple", "daily"]}}]),
    ("Write a 2-section answer about {t}. Mark the start of each section with 'SECTION X', where X is 1 or 2.",
     [{"id": "detectable_format:multiple_sections", "kwargs": {"section_spliter": "SECTION", "num_sections": 2}}]),
    ("Give two different short answers about {t}, separated by six asterisks: ******",
     [{"id": "combination:two_responses"}]),
    ("Is {t} something a child could learn? Answer with one of the following options: 'My answer is yes.', 'My answer is no.', 'My answer is maybe.'",
     [{"id": "detectable_format:constrained_response"}]),
    ("Write about {t} in fewer than 5 sentences, all in lowercase letters.",
     [{"id": "length_constraints:number_sentences", "kwargs": {"relation": "less than", "num_sentences": 5}},
      {"id": "change_case:all_lowercase"}]),
    ("Write exactly 4 bullet points about {t} using markdown '* ' bullets, and do not use any commas.",
     [{"id": "detectable_format:number_bullet_lists", "kwargs": {"num_bullets": 4}}, {"id": "punctuation:no_comma"}]),
]

HEALTH = [
    {"id": "health-code-1", "area": "coding", "kind": "code_tests",
     "prompt": "Write a Python function `add(a, b)` that returns the sum of a and b." + CODE_SUFFIX,
     "tests": "assert add(2, 3) == 5\nassert add(-1, 1) == 0\nassert add(0, 0) == 0", "reference": "def add(a, b):\n    return a + b", "max_tokens": 300},
    {"id": "health-code-2", "area": "coding", "kind": "code_tests",
     "prompt": "Write a Python function `is_even(n)` that returns True if the integer n is even, else False." + CODE_SUFFIX,
     "tests": "assert is_even(2)\nassert not is_even(3)\nassert is_even(0)\nassert not is_even(-1)", "reference": "def is_even(n):\n    return n % 2 == 0", "max_tokens": 300},
    {"id": "health-code-3", "area": "coding", "kind": "code_tests",
     "prompt": "Write a Python function `reverse_string(s)` that returns s reversed." + CODE_SUFFIX,
     "tests": "assert reverse_string('abc') == 'cba'\nassert reverse_string('') == ''\nassert reverse_string('a') == 'a'", "reference": "def reverse_string(s):\n    return s[::-1]", "max_tokens": 300},
    {"id": "health-math-1", "area": "math", "kind": "math_answer",
     "prompt": "What is 17 + 25? End with a line 'Answer: <number>'.", "answer": "42", "max_tokens": 200},
    {"id": "health-math-2", "area": "math", "kind": "math_answer",
     "prompt": "A box holds 6 eggs. How many eggs are in 7 boxes? End with a line 'Answer: <number>'.", "answer": "42", "max_tokens": 200},
    {"id": "health-inst-1", "area": "instruction", "kind": "instruction",
     "prompt": "Write one sentence about the sea in lowercase letters only.", "instructions": [{"id": "change_case:all_lowercase"}], "max_tokens": 120},
]


def coding_items():
    out = []
    for i, (name, stmt, ref, tests) in enumerate(CODING):
        out.append({"id": f"code-{i:03d}-{name}", "area": "coding", "kind": "code_tests", "prompt": stmt + CODE_SUFFIX,
                    "tests": tests, "reference": ref, "max_tokens": 1000})
    return out


def test_writing_items(runner):
    out, problems = [], []
    for i, (name, ref, hidden, *manual) in enumerate(TESTWRITE):
        ok, log = runner.passes(ref, hidden)
        if not ok:
            problems.append(f"{name}: reference fails its hidden tests: {log[-200:]}")
            continue
        buggy = []
        for m in manual[0] if manual else []:
            if runner.passes(m, hidden)[0]:
                problems.append(f"{name}: a hand-written buggy version passes the hidden tests")
            else:
                buggy.append(m)
        for m in sandbox.mutants(ref, limit=40, seed=i):
            if len(buggy) >= 4:
                break
            if m.count("return None") > ref.count("return None") or m.strip() == ref.strip():
                continue  # a mutant that just returns None is too easy to catch
            if not runner.passes(m, hidden)[0]:
                buggy.append(m)
        if len(buggy) < 3:
            problems.append(f"{name}: only {len(buggy)} distinguishable mutants")
            continue
        fn = ref.split("(")[0].replace("def ", "").strip()
        prompt = f"Here is a Python function `{fn}`:\n\n```python\n{ref}\n```" + TW_SUFFIX
        out.append({"id": f"tw-{i:03d}-{name}", "area": "test_writing", "kind": "test_writing", "prompt": prompt,
                    "reference": ref, "buggy": buggy, "max_tokens": 1000})
    return out, problems


def math_items(rng, per_template=2):
    out = []
    for t, (text, fn, ranges) in enumerate(MATH_TEMPLATES):
        made, tries = 0, 0
        while made < per_template and tries < 200:
            tries += 1
            vals = {}
            for k, r in ranges.items():
                lo, hi, *step = r
                vals[k] = rng.randrange(lo, hi + 1, step[0] if step else 1)
            if "a2" in vals and vals["a2"] <= vals["a"]:
                continue
            try:
                ans = fn(**vals)
            except ZeroDivisionError:
                continue
            rounded = "Round" in text or "rounded" in text
            if ans is None or ans <= 0 or (not rounded and abs(ans * 100 - round(ans * 100)) > 1e-6):
                continue  # positive answers; at most two decimals unless the question asks to round
            if t in (3, 10, 17) and float(ans) != int(ans):
                continue  # ages, added numbers and diagonals are whole numbers
            ans = int(ans) if float(ans) == int(ans) else round(ans, 4)
            prompt = text.format(**vals) + " Reason step by step, then end with a line 'Answer: <number>'."
            out.append({"id": f"math-{t:02d}-{made}", "area": "math", "kind": "math_answer", "prompt": prompt,
                        "answer": str(ans), "max_tokens": 800})
            made += 1
    return out


def instruction_items():
    out = []
    for i, topic in enumerate(INSTR_TOPICS):
        text, ins = INSTR_SPECS[i % len(INSTR_SPECS)]
        out.append({"id": f"inst-{i:03d}", "area": "instruction", "kind": "instruction", "prompt": text.format(t=topic),
                    "instructions": ins, "max_tokens": 600})
    return out


def replay_rows(path, n, rng):
    by_kind = {}
    with open(path) as f:
        for line in f:
            r = json.loads(line)
            msgs = r.get("messages") or []
            if len(msgs) < 2 or msgs[-1].get("role") != "assistant":
                continue
            if sum(len(m.get("content") or "") for m in msgs) > 5000:  # short rows only (the preset's seq)
                continue
            by_kind.setdefault(r.get("kind", "general"), []).append(r)
    kinds = sorted(by_kind)
    out = []
    for k in kinds:
        rows = by_kind[k]
        rng.shuffle(rows)
        for r in rows[: max(1, n // len(kinds))]:
            out.append({"messages": r["messages"], "kind": k, "source": "Core-1 mini training data (sft_4b2.jsonl)",
                        "license": "apache-2.0"})
    rng.shuffle(out)
    return out[:n]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--replay-from")
    ap.add_argument("--replay-rows", type=int, default=400)
    ap.add_argument("--hf-model", help="folder with the base model's config.json and tokenizer files")
    a = ap.parse_args()
    rng = random.Random(20261115)
    runner = sandbox.Runner(min_level="hook")
    os.makedirs(a.out, exist_ok=True)
    tw, problems = test_writing_items(runner)
    suite = coding_items() + math_items(rng) + instruction_items() + tw
    for it in coding_items():
        if not runner.passes(it["reference"], it["tests"])[0]:
            problems.append(f"{it['id']}: reference fails its tests")
    with open(os.path.join(a.out, "suite.jsonl"), "w") as f:
        for it in suite:
            f.write(json.dumps(it) + "\n")
    with open(os.path.join(a.out, "health.jsonl"), "w") as f:
        for it in HEALTH:
            f.write(json.dumps(it) + "\n")
    if a.replay_from:
        with open(os.path.join(a.out, "replay.jsonl"), "w") as f:
            for r in replay_rows(a.replay_from, a.replay_rows, rng):
                f.write(json.dumps(r) + "\n")
    if a.hf_model:
        dst = os.path.join(a.out, "hf-config")
        os.makedirs(dst, exist_ok=True)
        for name in ("config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "vocab.json",
                     "merges.txt", "chat_template.jinja"):
            if os.path.exists(os.path.join(a.hf_model, name)):
                shutil.copy2(os.path.join(a.hf_model, name), dst)
    counts = {}
    for it in suite:
        counts[it["area"]] = counts.get(it["area"], 0) + 1
    print(json.dumps({"counts": counts, "health": len(HEALTH), "problems": problems}, indent=1))
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
