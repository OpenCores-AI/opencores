"""Gate items generated on this computer for the maths and instruction areas (DESIGN-V2 3.6, change #4).

Why: a fixed shipped list of 40 maths or instruction items is too small to detect anything (DESIGN-V2 1.3) and
anyone can train on it. Generated items are unlimited, exact and private to the machine.

  maths         programmatic templates (word problems, fractions, percentages, ratios, rates, number theory,
                combinatorics, exact probability, equations, sequences, dates, units, geometry). The answer is
                computed by the generator with exact arithmetic (fractions.Fraction, integer enumeration,
                datetime), never by a model. Scored like any math_answer item ("Answer: <number>" line).
  instruction   a writing task x 1-3 constraints from scorers.INSTRUCTION_CHECKERS. Conflicting combinations
                are excluded by rule, and every item is proven satisfiable before it is used: witness() builds a
                response that the real checkers accept (an item without one is never emitted).

Determinism and privacy. Item `index` of area `area` in stream `stream` is generated from
HMAC-SHA256(gate key, "stream|area|index"), where the gate key is derived from the per-device secret that
signs the history (registry.device_secret, secret.key, 0600). The same machine always gets the same items
(the current model's cached gate results stay valid); another machine gets different ones. Two streams:
  select     used by the gate's adoption decision
  heldback   never used for a decision; only for `learn heldback` (drift check, numbers shown to the user)
Item ids carry a hash of the item's content, so a change of this file changes the ids and nothing stale is
reused from the evaluation cache.

Nothing here is taken from a benchmark (GSM8K, MATH, IFEval, HumanEval, MBPP): the templates, the wording of
the rules and the topics were written for OpenCores."""
import datetime
import hashlib
import hmac
import math
from fractions import Fraction

from .scorers import INSTRUCTION_CHECKERS, check_instructions

GENERATORS = ("math", "instruction")
STREAMS = ("select", "heldback")
VERSION = "gen1"


def gate_key(secret):
    """The key items are generated from, derived from the device secret (never the secret itself)."""
    return hmac.new(secret, b"opencores-gate-items/1", hashlib.sha256).digest()


class Draw:
    """Deterministic random draws from HMAC-SHA256(key, stream|area|index), counter mode. Platform and Python
    version independent (unlike random.Random's algorithms, which are not part of any contract)."""

    def __init__(self, key, stream, area, index):
        self.seed = hmac.new(key, f"{stream}|{area}|{index}".encode(), hashlib.sha256).digest()
        self.n = 0

    def u64(self):
        self.n += 1
        return int.from_bytes(hmac.new(self.seed, self.n.to_bytes(8, "big"), hashlib.sha256).digest()[:8], "big")

    def randint(self, a, b):
        return a + self.u64() % (b - a + 1)

    def choice(self, seq):
        return seq[self.randint(0, len(seq) - 1)]

    def sample(self, seq, k):
        pool, out = list(seq), []
        for _ in range(k):
            out.append(pool.pop(self.randint(0, len(pool) - 1)))
        return out

    def random(self):
        return self.u64() / 2 ** 64


# ================================================================ maths

NAMES = ["Ana", "Ben", "Chen", "Dara", "Eli", "Femi", "Gita", "Hugo", "Ines", "Jon", "Kemal", "Lena", "Mateo", "Nora",
         "Omar", "Priya", "Rosa", "Sven", "Tariq", "Uma", "Vera", "Wen", "Yusuf", "Zoe"]
SUFFIX = " Reason step by step, then end with a line 'Answer: <number>'."


def _terminates(fr):
    d = fr.denominator
    for p in (2, 5):
        while d % p == 0:
            d //= p
    return d == 1


def answer_text(fr):
    """Exact text of a Fraction answer: an integer, an exact decimal, or (non-terminating) 12 significant digits;
    the scorer compares numbers with a relative tolerance of 1e-6, so p/q answers match the last form."""
    fr = Fraction(fr)
    if fr.denominator == 1:
        return str(fr.numerator)
    if _terminates(fr):
        s = f"{fr.numerator / fr.denominator:.12f}".rstrip("0").rstrip(".")
        if Fraction(s) == fr:
            return s
        # exact long division for long terminating decimals
        sign = "-" if fr < 0 else ""
        n, d = abs(fr.numerator), fr.denominator
        whole, rem = divmod(n, d)
        digits = ""
        while rem:
            rem *= 10
            q, rem = divmod(rem, d)
            digits += str(q)
        return f"{sign}{whole}.{digits}"
    return f"{fr.numerator / fr.denominator:.12g}"


def _hint(fr):
    fr = Fraction(fr)
    if fr.denominator != 1 and not _terminates(fr):
        return " Give the exact value as a fraction in lowest terms, for example 7/12."
    return ""


def _round_cents(fr):
    """Round half up to two decimals, exactly."""
    fr = Fraction(fr)
    return Fraction(math.floor(fr * 100 + Fraction(1, 2)), 100)


def m_shop_change(d, L):
    name = d.choice(NAMES)
    things = d.sample(["pencils", "notebooks", "erasers", "rulers", "folders", "pens", "stickers"], 1 + L)
    parts, total = [], 0
    for t in things:
        price, qty = d.randint(15, 95 + 40 * L), d.randint(2, 4 + 2 * L)
        parts.append(f"{qty} {t} at {price} cents each")
        total += price * qty
    note = 5 * math.ceil((total / 100 + d.randint(1, 10)) / 5)
    text = (f"{name} buys " + ", ".join(parts[:-1]) + f" and {parts[-1]}, and pays with {note} dollars. "
            "How many cents of change does " + name + " get?")
    return text, Fraction(note * 100 - total)


def m_discount_total(d, L):
    price, n = d.randint(8, 40 + 20 * L), d.randint(3, 6 + 2 * L)
    disc = d.choice([5, 10, 15, 20, 25, 30])
    total = Fraction(price * n)
    text = f"A shop sells lamps at {price} dollars each. A customer buys {n} lamps"
    if L >= 3:
        k = d.randint(3, 4)
        free = n // (k + 1)
        total = Fraction(price * (n - free))
        text += f" during an offer where every {k + 1}th lamp is free (buy {k}, get 1 free)"
    total = total * (100 - disc) / 100
    text += f". The bill then gets a {disc} percent discount"
    if L >= 2:
        tax = d.choice([5, 8, 10, 12])
        total = total * (100 + tax) / 100
        text += f", and a {tax} percent sales tax is added to the discounted amount"
    text += ". What is the final amount in dollars? Give the exact value."
    return text, total


def m_fraction_add(d, L):
    def fr():
        q = d.randint(2, 6 + 3 * L)
        return Fraction(d.randint(1, q - 1), q)
    a, b = fr(), fr()
    expr, val = f"{a} + {b}", a + b
    if L >= 2:
        c = fr()
        expr, val = f"{a} + {b} - {c}", a + b - c
    if L >= 3:
        e = fr()
        expr, val = f"({a} + {b} - {c}) * {e}", (a + b - c) * e
    return f"Compute {expr} exactly.", val


def m_fraction_of_quantity(d, L):
    q1, q2 = d.randint(2, 6), d.randint(2, 6)
    p1, p2 = d.randint(1, q1 - 1), d.randint(1, q2 - 1)
    total = q1 * q2 * d.randint(2, 6 + 4 * L)
    left = Fraction(total) * (1 - Fraction(p1, q1)) * (1 - Fraction(p2, q2))
    text = (f"A tank holds {total} litres of water. First {p1}/{q1} of the water is used, then {p2}/{q2} of what remains "
            "is used.")
    if L >= 3:
        add = d.randint(5, 30)
        left += add
        text += f" Then {add} litres are added."
    return text + " How many litres are in the tank now?", left


def m_percent_chain(d, L):
    p = d.randint(4, 40) * 5
    steps = [(d.choice(["raised", "lowered"]), d.choice([5, 10, 12, 15, 20, 25, 30])) for _ in range(1 + L)]
    val = Fraction(p)
    words = []
    for kind, pc in steps:
        val = val * (100 + pc if kind == "raised" else 100 - pc) / 100
        words.append(f"{kind} by {pc} percent")
    text = f"A price of {p} dollars is " + ", then ".join(words) + ". What is the final price in dollars? Give the exact value."
    return text, val


def m_percent_of_what(d, L):
    pc = d.choice([4, 5, 8, 12, 15, 20, 24, 25, 35, 40, 45, 60, 75, 120, 150][: 6 + 3 * L])
    whole = d.randint(2, 40 * L) * 20
    part = Fraction(whole * pc, 100)
    return f"{answer_text(part)} is {pc} percent of what number?", Fraction(whole)


def m_percent_change(d, L):
    a = d.randint(2, 20 * L) * 20
    pc = d.choice([5, 10, 15, 20, 25, 30, 40, 50, 60, 75])
    up = d.random() < 0.5
    b = Fraction(a) * (100 + pc if up else 100 - pc) / 100
    text = (f"The number of visitors to a museum changed from {a} to {answer_text(b)} per day. By what percent did it "
            f"{'increase' if up else 'decrease'}?")
    return text, Fraction(pc)


def m_ratio_share(d, L):
    k = 2 + (L >= 2) + (L >= 3)
    ratio = [d.randint(1, 4 + 2 * L) for _ in range(k)]
    total = sum(ratio) * d.randint(3, 25 * L)
    names = d.sample(NAMES, k)
    who = d.randint(0, k - 1)
    text = (f"{', '.join(names[:-1])} and {names[-1]} share {total} dollars in the ratio {':'.join(map(str, ratio))}. "
            f"How many dollars does {names[who]} get?")
    return text, Fraction(total * ratio[who], sum(ratio))


def m_recipe(d, L):
    s, t = d.randint(2, 6), d.randint(3, 12 + 4 * L)
    f = d.randint(3, 18) * 25
    text = f"A recipe for {s} servings needs {f} grams of flour. How many grams of flour are needed for {t} servings?"
    val = Fraction(f * t, s)
    if L >= 3:
        bag = d.choice([500, 1000, 1500])
        text = (f"A bakery's recipe for {s} loaves needs {f} grams of flour. Flour comes in {bag} gram bags. How many bags "
                f"must the bakery open to make {t * 10} loaves?")
        val = Fraction(math.ceil(Fraction(f * t * 10, s) / bag))
    return text, val


def m_average_speed(d, L):
    legs = [(d.randint(2, 12) * 10, d.randint(3, 12) * 10) for _ in range(1 + min(L, 2))]
    tt = sum(Fraction(a, b) for a, b in legs)
    dist = sum(a for a, _ in legs)
    desc = ", then ".join(f"{a} km at {b} km/h" for a, b in legs)
    text = f"A cyclist rides {desc}. What is the average speed for the whole trip in km/h?"
    if L >= 3:
        rest = d.choice([10, 15, 20, 30])
        tt += Fraction(rest, 60)
        text = f"A cyclist rides {desc}, with a {rest}-minute rest in the middle. What is the average speed for the whole trip, rest included, in km/h?"
    return text, dist / tt


def m_work_rate(d, L):
    k = 2 if L < 3 else 3
    hrs = [d.randint(2, 6 + 3 * L) for _ in range(k)]
    names = d.sample(NAMES, k)
    rate = sum(Fraction(1, h) for h in hrs)
    text = " ".join(f"{n} alone paints a fence in {h} hours." for n, h in zip(names, hrs))
    return text + " How many minutes do they take working together?", 60 / rate


def m_pipes(d, L):
    f, dr = d.randint(6, 20), d.randint(1, 5)
    v = (f - dr) * d.randint(5, 30) if L == 1 else d.randint(10, 60) * 10
    text = (f"A tank holds {v} litres. A pipe fills it at {f} litres per minute while a leak drains {dr} litres per "
            "minute. Starting empty, how many minutes until it is full?")
    if L >= 3:
        start = d.randint(1, v // 4)
        text = text.replace("Starting empty", f"Starting with {start} litres in it")
        return text, Fraction(v - start, f - dr)
    return text, Fraction(v, f - dr)


def m_gcd(d, L):
    g = d.randint(2, 12 * L)
    nums = sorted({g * d.randint(2, 30 * L) for _ in range(2 + (L >= 2))})
    while len(nums) < 2:
        nums.append(nums[-1] + g)
    return f"What is the greatest common divisor of {_and(nums)}?", Fraction(math.gcd(*nums))


def m_lcm(d, L):
    nums = sorted({d.randint(3, 10 + 6 * L) for _ in range(2 + (L >= 2) + (L >= 3))})
    while len(nums) < 2:
        nums.append(nums[-1] + 1)
    return f"What is the least common multiple of {_and(nums)}?", Fraction(math.lcm(*nums))


def m_count_divisible(d, L):
    n = d.randint(10, 100 * L) * 10
    divs = sorted(set(d.sample([2, 3, 5, 6, 7, 9, 11, 13], 1 + L)))
    if d.random() < 0.5:
        cnt = sum(1 for x in range(1, n + 1) if any(x % k == 0 for k in divs))
        text = (f"How many integers from 1 to {n} inclusive are divisible by "
                + (f"{divs[0]}?" if len(divs) == 1 else f"at least one of {_and(divs)}?"))
    else:
        cnt = sum(1 for x in range(1, n + 1) if all(x % k for k in divs))
        text = (f"How many integers from 1 to {n} inclusive are not divisible by "
                + (f"{divs[0]}?" if len(divs) == 1 else f"any of {_and(divs)}?"))
    return text, Fraction(cnt)


def m_digit_sum_power(d, L):
    a, b = d.randint(2, 9 + 3 * L), d.randint(5, 6 + 6 * L)
    return f"What is the sum of the digits of {a}^{b}?", Fraction(sum(map(int, str(a ** b))))


def m_mod_power(d, L):
    a, b, m = d.randint(2, 20), d.randint(10, 40 * L), d.choice([7, 9, 11, 13, 17, 19, 23, 100][: 4 + 2 * L])
    return f"What is the remainder when {a}^{b} is divided by {m}?", Fraction(pow(a, b, m))


def m_num_divisors(d, L):
    primes = d.sample([2, 3, 5, 7, 11, 13], 1 + L)
    n = 1
    for p in primes:
        n *= p ** d.randint(1, 4 if p <= 5 else 2)
    count = sum(2 for k in range(1, math.isqrt(n) + 1) if n % k == 0) - (math.isqrt(n) ** 2 == n)
    return f"How many positive divisors does {n} have?", Fraction(count)


def _and(nums):
    nums = [str(x) for x in nums]
    return nums[0] if len(nums) == 1 else ", ".join(nums[:-1]) + " and " + nums[-1]


def _is_prime(n):
    return n > 1 and all(n % k for k in range(2, math.isqrt(n) + 1))


def m_sum_primes(d, L):
    a = d.randint(1, 50 * L)
    b = a + d.randint(20, 40 * L)
    return f"What is the sum of all prime numbers between {a} and {b} inclusive?", Fraction(sum(x for x in range(a, b + 1) if _is_prime(x)))


def m_choose(d, L):
    n, k = d.randint(6, 10 + 2 * L), d.randint(2, 4)
    if L == 1:
        return f"In how many ways can a committee of {k} be chosen from {n} people?", Fraction(math.comb(n, k))
    if L == 2:
        w = d.randint(2, n - 2)
        cnt = math.comb(n, k) - math.comb(n - w, k)
        return (f"A club has {n} members, {w} of whom are students. In how many ways can a committee of {k} be chosen "
                "that includes at least one student?"), Fraction(cnt)
    n1, n2, k1, k2 = d.randint(5, 9), d.randint(5, 9), d.randint(2, 3), d.randint(1, 3)
    return (f"A team of {k1} engineers and {k2} designers is chosen from {n1} engineers and {n2} designers. In how many "
            "ways can the team be chosen?"), Fraction(math.comb(n1, k1) * math.comb(n2, k2))


def m_arrangements(d, L):
    letters = d.sample(list("BCDFGKLMNPRST"), 2 + L)
    counts = [d.randint(1, 2 + (L >= 2)) for _ in letters]
    word = "".join(c * k for c, k in zip(letters, counts))
    word = "".join(d.sample(list(word), len(word)))
    cnt = math.factorial(len(word))
    for k in counts:
        cnt //= math.factorial(k)
    return f"How many distinct arrangements are there of the letters of the made-up word {word}?", Fraction(cnt)


def m_dice(d, L):
    k = 2 if L < 3 else 3
    faces = 6 if L == 1 else d.choice([6, 8])
    outcomes = [()]
    for _ in range(k):
        outcomes = [o + (f,) for o in outcomes for f in range(1, faces + 1)]
    s = d.randint(k + 1, k * faces - 1)
    if d.random() < 0.5:
        hit = sum(1 for o in outcomes if sum(o) == s)
        cond = f"the sum is exactly {s}"
    else:
        hit = sum(1 for o in outcomes if sum(o) >= s)
        cond = f"the sum is at least {s}"
    return f"{k} fair {faces}-sided dice numbered 1 to {faces} are rolled. What is the probability that {cond}?", Fraction(hit, len(outcomes))


def m_same_color(d, L):
    cols = d.sample(["red", "blue", "green", "yellow"], 2 + (L >= 2))
    cnt = [d.randint(2, 4 + 2 * L) for _ in cols]
    n = sum(cnt)
    draws = 2 if L < 3 else 3
    num = sum(math.comb(c, draws) for c in cnt)
    desc = ", ".join(f"{c} {col}" for c, col in zip(cnt, cols))
    return (f"A bag has {desc} marbles. {draws} marbles are drawn at random without replacement. What is the probability "
            "that they are all the same colour?"), Fraction(num, math.comb(n, draws))


def m_at_least_one(d, L):
    q = d.randint(3, 6 + 2 * L)
    p = Fraction(d.randint(1, q - 1), q)
    n = d.randint(2, 2 + L)
    return (f"A machine works on a given day with probability {p}, independently of other days. What is the probability "
            f"that it works on at least one of {n} days?"), 1 - (1 - p) ** n


def m_expected_value(d, L):
    k = 2 + L
    probs_raw = [d.randint(1, 5) for _ in range(k)]
    tot = sum(probs_raw)
    vals = [d.randint(-5, 20) for _ in range(k)]
    sectors = ", ".join(f"{p} of {tot} equal sectors win {v} points" if v >= 0 else f"{p} of {tot} equal sectors lose {-v} points"
                        for p, v in zip(probs_raw, vals))
    ev = sum(Fraction(p, tot) * v for p, v in zip(probs_raw, vals))
    return f"A spinner has {tot} equal sectors: {sectors}. What is the expected number of points per spin?", ev


def m_linear(d, L):
    a, c = d.randint(2, 6 + 3 * L), d.randint(2, 6 + 3 * L)
    while c == a:
        c += 1
    b, e = d.randint(-20, 20 * L), d.randint(-20, 20 * L)
    sign = lambda v: f"+ {v}" if v >= 0 else f"- {-v}"  # noqa: E731
    return f"Solve for x: {a}x {sign(b)} = {c}x {sign(e)}.", Fraction(e - b, a - c)


def m_system(d, L):
    x, y = d.randint(-9, 12 * L), d.randint(-9, 12 * L)
    while True:
        a, b, c, e = (d.randint(1, 4 + 2 * L) for _ in range(4))
        if a * e - b * c:
            break
    f1, f2 = a * x + b * y, c * x + e * y
    ask = d.choice(["x + y", "x - y", "x * y"]) if L >= 2 else "x + y"
    val = {"x + y": x + y, "x - y": x - y, "x * y": x * y}[ask]
    return f"If {a}x + {b}y = {f1} and {c}x + {e}y = {f2}, what is {ask}?", Fraction(val)


def m_arith_seq(d, L):
    a, step = d.randint(-10, 20), d.randint(2, 5 + 3 * L)
    n = d.randint(10, 20 + 20 * L)
    seq = [a + i * step for i in range(n)]
    if d.random() < 0.5:
        return f"An arithmetic sequence begins {seq[0]}, {seq[1]}, {seq[2]}, ... What is its {n}th term?", Fraction(seq[-1])
    return f"What is the sum of the first {n} terms of the arithmetic sequence {seq[0]}, {seq[1]}, {seq[2]}, ...?", Fraction(sum(seq))


def m_geom_sum(d, L):
    a, r, n = d.randint(1, 6), d.choice([2, 3, -2] if L < 3 else [2, 3, -2, Fraction(1, 2)]), d.randint(4, 5 + 2 * L)
    terms = [Fraction(a) * Fraction(r) ** i for i in range(n)]
    shown = ", ".join(answer_text(t) if t.denominator == 1 else str(t) for t in terms[:3])
    return f"What is the sum of the first {n} terms of the geometric sequence {shown}, ...?", sum(terms)


def m_recurrence(d, L):
    s, k, c, n = d.randint(1, 9), d.randint(2, 3), d.randint(-5, 9), d.randint(5, 6 + 2 * L)
    v = s
    for _ in range(n - 1):
        v = k * v + c
    sign = f"+ {c}" if c >= 0 else f"- {-c}"
    return f"A sequence has a(1) = {s} and a(n + 1) = {k}a(n) {sign} for n >= 1. What is a({n})?", Fraction(v)


MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November",
          "December"]


def _date(d, lo=1990, hi=2060):
    y = d.randint(lo, hi)
    m = d.randint(1, 12)
    day = d.randint(1, 28 if m == 2 else 30)
    return datetime.date(y, m, day)


def _fmt(dt):
    return f"{MONTHS[dt.month - 1]} {dt.day}, {dt.year}"


def m_days_between(d, L):
    a = _date(d)
    b = a + datetime.timedelta(days=d.randint(20, 120 * L * L))
    return f"How many days are there from {_fmt(a)} to {_fmt(b)}? Count {_fmt(b)} but not {_fmt(a)}.", Fraction((b - a).days)


def m_day_of_year(d, L):
    dt = _date(d, 1900 if L >= 3 else 1990, 2100 if L >= 3 else 2060)
    return f"{_fmt(dt)} is day number how many of its year (January 1 is day 1)?", Fraction(dt.timetuple().tm_yday)


def m_weekdays(d, L):
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    start, target = d.randint(0, 6), d.randint(0, 6)
    n = d.randint(20, 100 * L)
    cnt = sum(1 for i in range(n) if (start + i) % 7 == target)
    return (f"Day 1 of a festival is a {days[start]}. The festival lasts {n} days. On how many of those days is it a "
            f"{days[target]}?"), Fraction(cnt)


def m_unit_speed(d, L):
    if d.random() < 0.5:
        v = d.randint(10, 40 * L) * (5 if L == 1 else 1)
        return f"A car moves at {v} km/h. What is its speed in metres per second?", Fraction(v * 1000, 3600)
    v = d.randint(2, 30 * L)
    return f"A runner moves at {v} metres per second. What is the speed in km/h?", Fraction(v * 3600, 1000)


def m_unit_volume(d, L):
    a, b, c = d.randint(10, 40 + 20 * L), d.randint(10, 40), d.randint(5, 30)
    text = f"A box measures {a} cm by {b} cm by {c} cm inside. How many litres does it hold?"
    val = Fraction(a * b * c, 1000)
    if L >= 3:
        cups = d.choice([200, 250, 300])
        text = f"A box measures {a} cm by {b} cm by {c} cm inside. How many full {cups} ml cups of water does it hold?"
        val = Fraction(a * b * c // cups)
    return text, val


def m_time_total(d, L):
    parts = [(d.randint(0, 3), d.randint(1, 59), d.randint(0, 59) if L >= 3 else 0) for _ in range(2 + L)]
    desc = ", ".join(f"{h} h {m} min" + (f" {s} s" if L >= 3 else "") for h, m, s in parts)
    tot = sum(h * 3600 + m * 60 + s for h, m, s in parts)
    unit = "seconds" if L >= 3 else "minutes"
    return f"{len(parts)} tasks take {desc}. How many {unit} do they take in total?", Fraction(tot, 1 if L >= 3 else 60)


def m_l_shape(d, L):
    w, h = d.randint(8, 20 + 10 * L), d.randint(8, 20 + 10 * L)
    cw, ch = d.randint(2, w - 3), d.randint(2, h - 3)
    text = f"A rectangular garden is {w} m by {h} m. A {cw} m by {ch} m rectangular corner of it is paved. "
    if L >= 3:
        # the unpaved part is an L shape whose perimeter equals the rectangle's
        return text + "A fence goes all the way around the unpaved part. How many metres long is the fence?", Fraction(2 * (w + h))
    return text + "What is the unpaved area in square metres?", Fraction(w * h - cw * ch)


TRIPLES = [(3, 4, 5), (5, 12, 13), (8, 15, 17), (7, 24, 25), (20, 21, 29), (9, 40, 41)]


def m_pythagoras(d, L):
    a, b, c = d.choice(TRIPLES[: 2 + 2 * L])
    k = d.randint(1, 3 + 2 * L)
    a, b, c = a * k, b * k, c * k
    if d.random() < 0.5:
        return f"A right triangle has legs of {a} cm and {b} cm. What is its perimeter in cm?", Fraction(a + b + c)
    return f"A right triangle has a hypotenuse of {c} cm and one leg of {a} cm. What is its area in square cm?", Fraction(a * b, 2)


def m_shoelace(d, L):
    k = 3 if L < 3 else 4
    while True:
        pts = [(d.randint(-5, 5 * L), d.randint(-5, 5 * L)) for _ in range(k)]
        if k == 4:
            cx = sum(p[0] for p in pts) / 4
            cy = sum(p[1] for p in pts) / 4
            pts.sort(key=lambda p: math.atan2(p[1] - cy, p[0] - cx))
        area = Fraction(abs(sum(pts[i][0] * pts[(i + 1) % k][1] - pts[(i + 1) % k][0] * pts[i][1] for i in range(k))), 2)
        if area > 0 and len(set(pts)) == k:
            break
    name = "triangle" if k == 3 else "quadrilateral"
    return f"What is the area of the {name} with vertices " + ", ".join(f"({x}, {y})" for x, y in pts) + " (in that order)?", area


def m_clock(d, L):
    h, m = d.randint(1, 12), d.randint(0, 59) if L >= 2 else d.choice([0, 15, 30, 45])
    ang = abs(Fraction(60 * h - 11 * m, 2) % 360)
    ang = min(ang, 360 - ang)
    return f"What is the smaller angle, in degrees, between the hour and minute hands of a clock at {h}:{m:02d}?", ang


def m_ages(d, L):
    a, b = d.sample(NAMES, 2)
    kid = d.randint(3, 20)
    diff = d.randint(2, 30)
    y = d.randint(2, 15)
    s = 2 * kid + diff + 2 * y
    if L >= 2:
        k = d.randint(2, 4)
        # parent is k times the child's age now
        par = k * kid
        return (f"{a} is {k} times as old as {b}. In {y} years the sum of their ages will be {par + kid + 2 * y}. "
                f"How old is {b} now?"), Fraction(kid)
    return f"{a} is {diff} years older than {b}. In {y} years the sum of their ages will be {s}. How old is {b} now?", Fraction(kid)


def m_mixture(d, L):
    x, y = d.randint(1, 10) * 100, d.randint(1, 10) * 100
    a, b = d.randint(1, 20) * (1 if L > 1 else 5), d.randint(1, 20) * (1 if L > 1 else 5)
    text = f"{x} ml of a {a} percent salt solution is mixed with {y} ml of a {b} percent salt solution"
    salt = Fraction(x * a + y * b, 100)
    vol = x + y
    if L >= 3:
        w = d.randint(1, 5) * 100
        text += f", and then {w} ml of pure water is added"
        vol += w
    return text + ". What is the salt concentration of the mixture, in percent?", salt / vol * 100


def m_compound(d, L):
    p, r, n = d.randint(2, 40) * 50, d.choice([2, 3, 4, 5, 6, 8]), d.randint(2, 2 + L)
    val = _round_cents(Fraction(p) * Fraction(100 + r, 100) ** n)
    return (f"A savings account starts with {p} dollars and earns {r} percent interest compounded once a year. How many "
            f"dollars are in it after {n} years? Round to the nearest cent."), val


def m_base(d, L):
    base = 2 if L == 1 else d.choice([3, 5, 8]) if L == 2 else d.choice([5, 7, 12, 16])
    n = d.randint(20, 400 * L)
    digits, v = "", n
    while v:
        digits = "0123456789ABCDEF"[v % base] + digits
        v //= base
    return f"What is the base-{base} number {digits} written in base 10?", Fraction(n)


def m_missing_average(d, L):
    k = d.randint(4, 5 + 2 * L)
    vals = [d.randint(10, 60 + 30 * L) for _ in range(k)]
    total = sum(vals) + d.randint(10, 90)
    while total % (k + 1):
        total += 1
    missing = total - sum(vals)
    return (f"The average of {k + 1} numbers is {total // (k + 1)}. {k} of them are {', '.join(map(str, vals))}. "
            "What is the remaining number?"), Fraction(missing)


def m_simple_interest_rate(d, L):
    p, r, t = d.randint(2, 40) * 100, d.choice([2, 3, 4, 5, 6, 7]), d.randint(2, 4 + L)
    interest = Fraction(p * r * t, 100)
    return (f"A loan of {p} dollars earns simple interest for {t} years and the total interest is {answer_text(interest)} "
            "dollars. What is the yearly interest rate in percent?"), Fraction(r)


def m_consecutive(d, L):
    k = d.randint(3, 3 + 2 * L)
    start = d.randint(-20, 60 * L)
    step = 2 if L >= 2 else 1
    nums = [start + step * i for i in range(k)]
    kind = "consecutive integers" if step == 1 else ("consecutive even integers" if start % 2 == 0 else "consecutive odd integers")
    return f"The sum of {k} {kind} is {sum(nums)}. What is the largest of them?", Fraction(nums[-1])


MATH_TEMPLATES = [m_shop_change, m_discount_total, m_fraction_add, m_fraction_of_quantity, m_percent_chain, m_percent_of_what,
                  m_percent_change, m_ratio_share, m_recipe, m_average_speed, m_work_rate, m_pipes, m_gcd, m_lcm,
                  m_count_divisible, m_digit_sum_power, m_mod_power, m_num_divisors, m_sum_primes, m_choose,
                  m_arrangements, m_dice, m_same_color, m_at_least_one, m_expected_value, m_linear, m_system, m_arith_seq,
                  m_geom_sum, m_recurrence, m_days_between, m_day_of_year, m_weekdays, m_unit_speed, m_unit_volume,
                  m_time_total, m_l_shape, m_pythagoras, m_shoelace, m_clock, m_ages, m_mixture, m_compound, m_base,
                  m_missing_average, m_simple_interest_rate, m_consecutive]


def _too_fine(ans):
    """True when a mistake in the answer's last digit would still pass the scorer's relative tolerance (1e-6):
    such an item could not tell a right answer from a nearly right one, so it is drawn again."""
    ans = Fraction(ans)
    if not _terminates(ans):
        return False
    txt = answer_text(ans)
    decimals = len(txt.split(".")[1]) if "." in txt else 0
    return Fraction(1, 10 ** decimals) <= Fraction(2, 10 ** 6) * max(1, abs(ans))


def math_item(key, stream, area, index, levels=(1, 2, 3)):
    d = Draw(key, stream, area, index)
    t = MATH_TEMPLATES[index % len(MATH_TEMPLATES)]
    level = levels[d.randint(0, len(levels) - 1)]
    for _ in range(50):
        text, ans = t(d, level)
        if not _too_fine(ans):
            break
    prompt = text + _hint(ans) + SUFFIX
    return {"area": area, "kind": "math_answer", "prompt": prompt, "answer": answer_text(ans), "max_tokens": 900,
            "template": t.__name__[2:], "level": level}


# ================================================================ instructions

TASKS = ["Write a short explanation of {t}.", "Write a friendly email to a coworker about {t}.",
         "Write a brief guide to {t} for a beginner.", "Describe {t} to a curious twelve-year-old.",
         "Write a short blog post about {t}.", "Write a note for a community newsletter about {t}.",
         "Explain {t} as if you were giving a short talk.", "Write a short story in which a character learns about {t}.",
         "Write a summary of the main points about {t}.", "Write advice for someone who wants to learn about {t}."]
TOPICS = ["why people keep houseplants", "how a bicycle gear works", "the water cycle", "why bread rises",
          "planning a weekly budget", "what makes a good password", "how bees make honey", "the printing press",
          "why the sky looks blue", "starting to run", "what a compiler does", "how tides happen", "why sleep matters",
          "caring for a cast-iron pan", "composting at home", "how a library catalog helps readers", "map projections",
          "how vaccines train the immune system", "walkable cities", "how solar panels make power", "leap years",
          "brewing tea", "what a spreadsheet is good for", "how owls hunt at night", "the basic rules of chess",
          "writing a thank-you note", "why rivers bend", "how a refrigerator keeps food cold", "recycling plastic",
          "how clouds form", "preparing for a job interview", "what a museum curator does", "why cats purr",
          "how a lighthouse works", "a balanced diet", "how trains switch tracks", "music and focus", "packing for a trip",
          "what an earthquake is", "how a seed becomes a plant", "keeping a journal", "learning a second language",
          "how a postal system routes letters", "saving water at home", "how a camera lens focuses light",
          "the life of a honeybee colony", "repairing a flat bicycle tyre", "why we yawn", "how an elevator works",
          "planning a vegetable garden", "how a dam makes electricity", "the history of the bicycle",
          "choosing a good book", "how wind turbines work", "why leaves change colour", "organising a small event",
          "how a thermometer works", "what makes bread go stale", "how airplanes stay in the air", "a good morning routine"]
KEYWORDS = ["lantern", "harbor", "orchard", "compass", "meadow", "ribbon", "pebble", "willow", "canvas", "beacon",
            "garden", "river", "window", "letter", "button", "candle"]
FORBIDDEN = ["very", "really", "just", "thing", "stuff", "basically", "actually", "literally", "obviously", "maybe"]
END_PHRASES = ["Is there anything else I can help with?", "Thank you for reading.", "That is all for today.",
               "Let me know if you have any questions."]
FIRST_WORDS = ["today", "first", "remember", "finally", "imagine", "consider", "often", "here"]
PLACEHOLDER_NAMES = ["name", "date", "place", "time", "amount", "address", "company"]

FILLER = ["This note gives a short and clear answer.", "Each part here stays simple and plain.",
          "The main idea is easy to follow.", "Good habits help people every day.",
          "Small steps often lead to steady results.", "It helps to start with the basic facts.",
          "Many people find this topic useful.", "A calm plan makes the work feel lighter.",
          "The details matter more than one might think.", "Patience turns a hard task into a set of small ones.",
          "Careful notes save time later on.", "A good result comes from steady effort.",
          "Most of the work happens in the first hour.", "There is no need to rush the early stages.",
          "People learn best when they try things for themselves.", "Simple tools often work as well as fancy ones."]

# (group, incompatible ids). At most one constraint per group.
SPEC = {
    "change_case:all_lowercase": ("case", ()),
    "change_case:all_capital": ("case", ("detectable_format:constrained_response",)),
    "change_case:capital_word_frequency": ("case", ()),
    "punctuation:no_comma": ("comma", ("detectable_format:json_format",)),
    "startend:quotation": ("wrap", ("detectable_format:json_format", "detectable_format:title")),
    "detectable_format:title": ("title", ("detectable_format:json_format", "length_constraints:nth_paragraph_first_word")),
    "startend:end_checker": ("end", ("detectable_format:json_format",)),
    "detectable_content:postscript": ("end", ("detectable_format:json_format",)),
    "detectable_format:constrained_response": ("end", ("detectable_format:json_format", "change_case:all_lowercase")),
    "length_constraints:number_paragraphs": ("structure", ()),
    "length_constraints:nth_paragraph_first_word": ("structure", ()),
    "detectable_format:number_bullet_lists": ("structure", ()),
    "detectable_format:multiple_sections": ("structure", ()),
    "combination:two_responses": ("structure", ()),
    "detectable_format:json_format": ("structure", ("length_constraints:number_sentences", "detectable_content:number_placeholders",
                                                     "detectable_format:number_highlighted_sections",
                                                     "change_case:capital_word_frequency", "change_case:all_capital")),
    "detectable_content:number_placeholders": ("placeholders", ()),
    "detectable_format:number_highlighted_sections": ("highlights", ()),
    "keywords:existence": ("keywords", ()),
    "keywords:frequency": ("keywords", ()),
    "keywords:forbidden_words": ("forbidden", ()),
    "keywords:letter_frequency": ("letters", ()),
    "length_constraints:number_sentences": ("sentences", ()),
    "length_constraints:number_words": ("words", ()),
}
# ids the generator never uses: repeating the prompt conflicts with most other rules and adds nothing new
UNUSED = {"combination:repeat_prompt"}


def _make(d, cid, L):
    """(instruction dict, rule text) for one constraint id with drawn parameters."""
    kw = None
    if cid == "change_case:all_lowercase":
        text = "Write your whole response in lowercase letters only, with no capital letters anywhere."
    elif cid == "change_case:all_capital":
        text = "Write your whole response in English, in capital letters only."
    elif cid == "change_case:capital_word_frequency":
        rel = d.choice(["at least", "less than"])
        k = d.randint(2, 4 + 2 * L) if rel == "at least" else d.randint(3, 6)
        kw = {"capital_relation": rel, "capital_frequency": k}
        text = f"Use words written entirely in capital letters {'at least' if rel == 'at least' else 'fewer than'} {k} times."
    elif cid == "punctuation:no_comma":
        text = "Do not use any commas."
    elif cid == "startend:quotation":
        text = "Wrap your entire response in double quotation marks."
    elif cid == "detectable_format:title":
        text = "Give your response a title wrapped in double angular brackets, such as <<a title>>."
    elif cid == "startend:end_checker":
        p = d.choice(END_PHRASES)
        kw = {"end_phrase": p}
        text = f'Finish your response with the exact phrase "{p}" and write nothing after it.'
    elif cid == "detectable_content:postscript":
        m = d.choice(["P.S.", "P.P.S"])
        kw = {"postscript_marker": m}
        text = f"At the end of your response, add a postscript starting with {m}"
    elif cid == "detectable_format:constrained_response":
        text = ("End your response with one of these exact sentences: 'My answer is yes.', 'My answer is no.' or "
                "'My answer is maybe.'")
    elif cid == "length_constraints:number_paragraphs":
        n = d.randint(2, 3 + L)
        kw = {"num_paragraphs": n}
        text = f"Write exactly {n} paragraphs, separated from each other by the markdown divider ***."
    elif cid == "length_constraints:nth_paragraph_first_word":
        n = d.randint(2, 3 + L)
        i = d.randint(1, n)
        w = d.choice(FIRST_WORDS)
        kw = {"num_paragraphs": n, "nth_paragraph": i, "first_word": w}
        text = (f"Write exactly {n} paragraphs, separated by blank lines (two new lines). Paragraph {i} must start with "
                f'the word "{w}".')
    elif cid == "detectable_format:number_bullet_lists":
        n = d.randint(2, 3 + 2 * L)
        kw = {"num_bullets": n}
        text = (f"Include exactly {n} markdown bullet points, each on its own line starting with '* '. No other line may "
                "start with '*' or '-'.")
    elif cid == "detectable_format:multiple_sections":
        n = d.randint(2, 2 + L)
        spl = d.choice(["SECTION", "Section", "PART", "Part"])
        kw = {"section_spliter": spl, "num_sections": n}
        text = f"Divide your response into {n} sections. Start each section with '{spl} X', where X is the section number."
    elif cid == "combination:two_responses":
        text = ("Give two different responses. Separate them with a line of six asterisks (******) and write nothing "
                "else around them.")
    elif cid == "detectable_format:json_format":
        text = "Format your entire output as valid JSON. You may put it in a ```json code block."
    elif cid == "detectable_content:number_placeholders":
        n = d.randint(1, 2 + L)
        kw = {"num_placeholders": n}
        text = f"Include at least {n} placeholder{'s' if n > 1 else ''} in square brackets, such as [name]."
    elif cid == "detectable_format:number_highlighted_sections":
        n = d.randint(1, 2 + L)
        kw = {"num_highlights": n}
        text = f"Highlight at least {n} part{'s' if n > 1 else ''} of your response with markdown, for example *highlighted part*."
    elif cid == "keywords:existence":
        ks = d.sample(KEYWORDS, 1 + (L >= 2))
        kw = {"keywords": ks}
        text = "Include the word" + (f' "{ks[0]}".' if len(ks) == 1 else f's "{ks[0]}" and "{ks[1]}".')
    elif cid == "keywords:frequency":
        k = d.choice(KEYWORDS)
        f = d.randint(2, 2 + L)
        kw = {"keyword": k, "relation": "at least", "frequency": f}
        text = f'Use the word "{k}" at least {f} times.'
    elif cid == "keywords:forbidden_words":
        ws = d.sample(FORBIDDEN, 2 + L)
        kw = {"forbidden_words": ws}
        text = "Do not use any of these words: " + ", ".join(f'"{w}"' for w in ws) + "."
    elif cid == "keywords:letter_frequency":
        if d.random() < 0.5:
            letter, rel, k = d.choice(list("etaoinsr")), "at least", d.randint(10, 10 + 15 * L)
        else:
            letter, rel, k = d.choice(list("jqxz")), "less than", d.randint(2, 5)
        kw = {"letter": letter, "let_relation": rel, "let_frequency": k}
        text = f"Use the letter '{letter}' {'at least' if rel == 'at least' else 'fewer than'} {k} times in your response."
    elif cid == "length_constraints:number_sentences":
        rel = d.choice(["at least", "less than"])
        k = d.randint(3, 4 + 3 * L) if rel == "at least" else d.randint(4, 6 + 2 * L)
        kw = {"relation": rel, "num_sentences": k}
        text = f"Write {'at least' if rel == 'at least' else 'fewer than'} {k} sentences."
    elif cid == "length_constraints:number_words":
        rel = d.choice(["at least", "less than"])
        n = d.randint(6, 10 + 6 * L) * 10 if rel == "at least" else d.randint(6, 8 + 4 * L) * 10
        kw = {"relation": rel, "num_words": n}
        text = f"Your response must contain {'at least' if rel == 'at least' else 'fewer than'} {n} words."
    else:
        raise ValueError(cid)
    ins = {"id": cid}
    if kw:
        ins["kwargs"] = kw
    return ins, text


def _choose_ids(d, k):
    chosen, groups = [], set()
    ids = sorted(SPEC)
    for _ in range(40):
        if len(chosen) == k:
            break
        cid = d.choice(ids)
        g, bad = SPEC[cid]
        if g in groups or cid in chosen or any(c in bad or cid in SPEC[c][1] for c in chosen):
            continue
        chosen.append(cid)
        groups.add(g)
    return chosen


def _sentences(n, start=0):
    return [FILLER[(start + i) % len(FILLER)] for i in range(n)]


def _build(by, s):
    """A response with about s filler sentences that follows the structural rules in `by` ({id: kwargs})."""
    extra = []
    if "keywords:existence" in by:
        extra.append("This part mentions " + " and the ".join(by["keywords:existence"]["keywords"]) + ".")
    if "keywords:frequency" in by:
        k = by["keywords:frequency"]
        extra.append("Here is a " + " and a ".join([k["keyword"]] * k["frequency"]) + ".")
    if "detectable_content:number_placeholders" in by:
        n = by["detectable_content:number_placeholders"]["num_placeholders"]
        extra.append("Please fill in " + " and ".join(f"[{PLACEHOLDER_NAMES[i % len(PLACEHOLDER_NAMES)]}]" for i in range(n)) + ".")
    if "detectable_format:number_highlighted_sections" in by:
        n = by["detectable_format:number_highlighted_sections"]["num_highlights"]
        extra += [f"Note the *key point {i + 1}* here." for i in range(n)]
    if "change_case:capital_word_frequency" in by:
        k = by["change_case:capital_word_frequency"]
        if k["capital_relation"] == "at least":
            extra.append("Some words are LOUD: " + " ".join(["NOW"] * k["capital_frequency"]) + ".")
    if "keywords:letter_frequency" in by:
        k = by["keywords:letter_frequency"]
        if k["let_relation"] == "at least":
            extra.append("Then " + " ".join([{"e": "seven", "t": "total", "a": "banana", "o": "onto", "i": "inside",
                                              "n": "nine", "s": "seas", "r": "error"}[k["letter"]]] * k["let_frequency"]) + ".")
    body = _sentences(s) + extra
    if "detectable_format:json_format" in by:
        text = '{"answer": "' + " ".join(body) + '"}'
        return _finish(by, text)
    if "length_constraints:number_paragraphs" in by:
        n = by["length_constraints:number_paragraphs"]["num_paragraphs"]
        paras = _split(body, n)
        text = "\n***\n".join(" ".join(p) for p in paras)
    elif "length_constraints:nth_paragraph_first_word" in by:
        k = by["length_constraints:nth_paragraph_first_word"]
        paras = _split(body, k["num_paragraphs"])
        paras[k["nth_paragraph"] - 1] = [k["first_word"].capitalize() + " this paragraph begins."] + paras[k["nth_paragraph"] - 1]
        text = "\n\n".join(" ".join(p) for p in paras)
    elif "detectable_format:number_bullet_lists" in by:
        n = by["detectable_format:number_bullet_lists"]["num_bullets"]
        bullets = _sentences(n, 7)
        text = " ".join(body) + "\n\n" + "\n".join("* " + b for b in bullets)
    elif "detectable_format:multiple_sections" in by:
        k = by["detectable_format:multiple_sections"]
        parts = _split(body, k["num_sections"])
        text = "\n\n".join(f"{k['section_spliter']} {i + 1}\n" + " ".join(p) for i, p in enumerate(parts))
    elif "combination:two_responses" in by:
        a, b = _split(body, 2)
        text = " ".join(a) + "\n******\n" + "First of the second response. " + " ".join(b)
    else:
        text = " ".join(body)
    if "detectable_format:title" in by:
        text = "<<A Short Answer>>\n" + text
    return _finish(by, text)


def _split(body, n):
    body = list(body)
    while len(body) < n:
        body.append(FILLER[len(body) % len(FILLER)])
    size = len(body) / n
    return [body[round(i * size):round((i + 1) * size)] for i in range(n)]


def _finish(by, text):
    if "detectable_format:constrained_response" in by:
        text += "\nMy answer is yes."
    if "detectable_content:postscript" in by:
        text += "\n" + by["detectable_content:postscript"]["postscript_marker"] + " One more small point."
    if "startend:end_checker" in by:
        text += " " + by["startend:end_checker"]["end_phrase"]
    if "change_case:all_lowercase" in by:
        text = text.lower()
    if "change_case:all_capital" in by:
        text = text.upper()
    if "punctuation:no_comma" in by:
        text = text.replace(",", "")
    if "startend:quotation" in by:
        text = '"' + text + '"'
    return text


def witness(instructions, max_sentences=60):
    """A response that every listed checker accepts, or None if this generator cannot build one (the item is then
    not emitted). Proves the item is satisfiable; also the mock model's correct answer."""
    by = {i["id"]: dict(i.get("kwargs") or {}) for i in instructions}
    for s in range(1, max_sentences):
        text = _build(by, s)
        if check_instructions(text, instructions):
            return text
    return None


def instruction_item(key, stream, area, index, levels=(1, 2, 3)):
    d = Draw(key, stream, area, index)
    level = levels[d.randint(0, len(levels) - 1)]
    task = d.choice(TASKS).format(t=d.choice(TOPICS))
    for _ in range(30):
        ids = _choose_ids(d, level)
        made = [_make(d, cid, level) for cid in ids]
        instructions = [m[0] for m in made]
        if witness(instructions) is not None:
            rules = [m[1] for m in made]
            prompt = task + ("\n\nRules:\n" + "\n".join("- " + r for r in rules) if len(rules) > 1 else " " + rules[0])
            return {"area": area, "kind": "instruction", "prompt": prompt, "instructions": instructions, "max_tokens": 700,
                    "level": level}
    raise RuntimeError("no satisfiable instruction combination")  # never seen in the tests (30 tries per item)


# ================================================================ items for a pack

def _with_id(item, stream, index):
    h = hashlib.sha256(f"{VERSION}|{item['prompt']}|{item.get('answer')}|{item.get('instructions')}".encode()).hexdigest()[:8]
    item["id"] = f"g-{item['area']}-{stream[0]}{index:05d}-{h}"
    item["generated"] = stream
    return item


def generate(key, stream, area, cfg, count):
    """count items of one generated area. cfg: the manifest's entry {"generator", "items", "levels"?}."""
    if stream not in STREAMS:
        raise ValueError(stream)
    gen = cfg.get("generator")
    levels = tuple(cfg.get("levels") or (1, 2, 3))
    fn = {"math": math_item, "instruction": instruction_item}.get(gen)
    if fn is None:
        raise ValueError(f"unknown generator {gen}")
    return [_with_id(fn(key, stream, area, i, levels), stream, i) for i in range(int(count))]


def validate_config(gen):
    """Problems in a manifest's "generated" section (a list of strings)."""
    problems = []
    if not isinstance(gen, dict):
        return ["generated: not an object"]
    for area, cfg in gen.items():
        if area == "heldback_items":
            if not isinstance(cfg, int) or cfg < 0:
                problems.append("generated.heldback_items: not a count")
            continue
        if not isinstance(cfg, dict) or cfg.get("generator") not in GENERATORS:
            problems.append(f"generated.{area}: unknown generator")
            continue
        if not isinstance(cfg.get("items"), int) or cfg["items"] < 1:
            problems.append(f"generated.{area}: items must be a positive count")
        lv = cfg.get("levels")
        if lv is not None and (not isinstance(lv, list) or not lv or any(x not in (1, 2, 3) for x in lv)):
            problems.append(f"generated.{area}: levels must be a list of 1, 2, 3")
    return problems


def areas_of(gen):
    return {a: c for a, c in (gen or {}).items() if a != "heldback_items" and isinstance(c, dict)}


def select_items(pack_manifest, key):
    out = []
    for area, cfg in sorted(areas_of(pack_manifest.get("generated")).items()):
        out += generate(key, "select", area, cfg, cfg["items"])
    return out


def heldback_items(pack_manifest, key):
    gen = pack_manifest.get("generated") or {}
    n = int(gen.get("heldback_items", 0) or 0)
    out = []
    for area, cfg in sorted(areas_of(gen).items()):
        out += generate(key, "heldback", area, cfg, n)
    return out


def coverage():
    """Which scorer ids the instruction generator can use (for the tests and `suite check`)."""
    return sorted(set(SPEC) & set(INSTRUCTION_CHECKERS))
