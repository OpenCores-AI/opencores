"""The contribution scrubber (learn/contribute_scrub.py): realistic texts that must be dropped, and ordinary
exercise texts that must pass."""
import unittest

from .helpers import APP_DIR  # noqa: F401
from learn import contribute_scrub as scrub

SOLUTION = "def running_max(xs):\n    out, best = [], None\n    for x in xs:\n        best = x if best is None or x > best else best\n        out.append(best)\n    return out"
TESTS = "\n".join([
    "assert running_max([]) == []", "assert running_max([1]) == [1]", "assert running_max([1, 3, 2]) == [1, 3, 3]",
    "assert running_max([5, 4, 3]) == [5, 5, 5]", "assert running_max([-1, -2, 0]) == [-1, -1, 0]",
    "assert running_max([2, 2, 2]) == [2, 2, 2]"])
TASK = ("Write running_max(xs) that returns a list where each position holds the largest value seen so far in xs. "
        "An empty list gives an empty list.")


def item(**kw):
    base = {"task": TASK, "tests": TESTS, "solution": SOLUTION,
            "attempts": [{"code": SOLUTION, "ok": True, "error": None}, {"code": "def running_max(xs):\n    return xs", "ok": False, "error": "AssertionError"}]}
    base.update(kw)
    return base


# Every one of these must be refused. Keys and tokens are synthetic but have the real shapes.
POSITIVES = {
    "aws access key": 'client = connect(key="AKIAIOSFODNN7EXAMPLE")',
    "github token": "TOKEN = 'ghp_1234567890abcdefghijklmnopqrstuvwxyzAB'",
    "fine-grained github token": "github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz0123456789",
    "slack token": "hook = 'xoxb-123456789012-abcdefghijkl'",
    "google api key": "url = base + '?key=AIzaSyA1234567890abcdefghijklmnopqrstu'",
    "openai-style key": "api = 'sk-proj-abcdefghijklmnopqrstuvwxyz012345'",
    "sk-ant-style key": "k = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz'",
    "stripe key": "stripe.key = 'sk_live_51Habcdefghijklmnopqrstuv'",
    "jwt": "auth = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'",
    "private key block": "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----",
    "rsa private key": "-----BEGIN RSA PRIVATE KEY-----",
    "password in url": "db = connect('postgres://admin:hunter2secret@db.internal:5432/app')",
    "password assignment": 'password = "S3cr3t!pass"',
    "api key assignment": "API_KEY: 'abcdef123456'",
    "bearer header": "headers = {'Authorization': 'Bearer abcdefghijklmnop1234567890'}",
    "long hex secret": "secret = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'",
    "base64 blob": "blob = 'QWxhZGRpbjpvcGVuIHNlc2FtZQ9XyZabc123DEF456ghiJKLmno'",
    "email": "send_report('maria.gonzalez@acme-corp.com')",
    "email in statement": "Notify jdoe@gmail.com when the stock is low.",
    "us phone": "call('(415) 555-0132')",
    "intl phone": "phone = '+54 11 4567 8901'",
    "dashed phone": "contact = '212-555-0199'",
    "mac home path": "data = load('/Users/maria/projects/payroll/data.csv')",
    "linux home path": "LOG = '/home/jdoe/app/log.txt'",
    "windows home path": r"path = 'C:\\Users\\jdoe\\Documents\\budget.xlsx'",
    "tilde path": "cfg = read('~/.config/app.toml')",
    "hostname": "fetch('https://api.acme-internal.com/v1/orders')",
    "internal host": "HOST = 'build-server.corp'",
    "ipv4": "server = '10.0.4.17'",
    "ipv4 private": "connect('192.168.1.20', 8080)",
    "ipv6": "addr = 'fe80::1ff:fe23:4567:890a'",
}

# Ordinary exercise text that must pass.
NEGATIVES = {
    "plain code": SOLUTION,
    "example email": "assert is_valid_email('alice@example.com')",
    "test domain email": "assert parse('bob@mail.test') == ('bob', 'mail.test')",
    "loopback ip": "assert is_loopback('127.0.0.1')",
    "documentation ip": "assert parse_ip('192.0.2.10') == [192, 0, 2, 10]",
    "example url": "assert domain('https://www.example.com/path') == 'www.example.com'",
    "float arithmetic": "assert round(3.14159 * 2, 2) == 6.28",
    "version tuple": "assert parse_version('1.2.3') == (1, 2, 3)",
    "method chain": "result = text.strip().lower().split()",
    "dict access": "assert counts['apples'] == 3",
    "short hex": "assert to_hex(255) == 'ff'",
    "big integer": "assert factorial(20) == 2432902008176640000",
    "dates": "assert days_between('2024-01-01', '2024-03-01') == 60",
    "time": "assert to_minutes('12:30') == 750",
    "password checker without secret": "assert is_strong(word) is False",
    "attribute named info": "item.info = {}",
    "slices": "assert evens(xs)[::2] == xs[1::2]",
    "clock": "assert seconds('12:30:45') == 45045",
}


class Patterns(unittest.TestCase):
    def test_positives_are_dropped(self):
        for name, text in POSITIVES.items():
            self.assertIsNotNone(scrub.text_problem(text), name)

    def test_negatives_pass(self):
        for name, text in NEGATIVES.items():
            self.assertIsNone(scrub.text_problem(text), f"{name}: {scrub.text_problem(text)}")

    def test_local_names(self):
        self.assertEqual(scrub.text_problem("report for mariagonzalez today", {"mariagonzalez"}), "local_name")
        self.assertIsNone(scrub.text_problem("report for maria_gonzalez_ltd", set()))
        self.assertIsNone(scrub.text_problem("compute the user count", {"mariagonzalez"}))
        # generic account names are never used as patterns
        self.assertNotIn("user", scrub.local_names())
        self.assertNotIn("admin", scrub.local_names())

    def test_this_computers_names_are_found(self):
        names = scrub.local_names()
        import getpass
        u = getpass.getuser().lower()
        if len(u) >= 3 and u not in scrub.GENERIC_USERS:
            self.assertIn(u, names)
            self.assertEqual(scrub.text_problem(f"path for {u} files", names), "local_name")


class Shape(unittest.TestCase):
    def test_good_item(self):
        self.assertIsNone(scrub.item_problem(item()))

    def test_dropped_shapes(self):
        cases = {
            "short task": item(task="Sort a list."),
            "too long": item(task="x" * 2500),
            "no function": item(solution="x = 1"),
            "few asserts": item(tests="assert running_max([]) == []"),
            "tests do not call it": item(tests="\n".join(["assert 1 + 1 == 2"] * 6)),
            "os import": item(solution="import os\n" + SOLUTION),
            "subprocess": item(solution="import subprocess\n" + SOLUTION),
            "from import": item(solution="from pathlib import Path\n" + SOLUTION),
            "relative import": item(solution="from . import x\n" + SOLUTION),
            "open call": item(solution=SOLUTION + "\n\ndef save(x):\n    open('f', 'w').write(x)"),
            "eval": item(tests=TESTS + "\nassert eval('1') == 1"),
            "dunder escape": item(solution=SOLUTION + "\n\ndef boom():\n    return ().__class__.__bases__[0].__subclasses__()"),
            "builtins": item(solution=SOLUTION + "\n\ndef boom():\n    return __builtins__"),
            "does not parse": item(solution="def running_max(xs) return xs"),
            "attempt with secret": item(attempts=[{"code": SOLUTION + "\nKEY = 'AKIAIOSFODNN7EXAMPLE'", "ok": True, "error": None}]),
            "too many attempts": item(attempts=[{"code": SOLUTION, "ok": True, "error": None}] * 9),
            "email in task": item(task=TASK + " Send the result to ops@acme-corp.com."),
        }
        for name, it in cases.items():
            self.assertIsNotNone(scrub.item_problem(it), name)

    def test_overlap_with_the_users_own_request(self):
        req = "my invoice parser for the warehouse breaks when the supplier code has a dash in it and I need totals per supplier"
        copied = "Write a function: my invoice parser for the warehouse breaks when the supplier code has a dash"
        fresh = "Write group_totals(rows) that sums the amount of each (code, amount) pair per code."
        self.assertTrue(scrub.overlaps_source([copied], [req]))
        self.assertFalse(scrub.overlaps_source([fresh], [req]))
        code = "def parse_line(line):\n    supplier, sku, qty = line.split(';')\n    return supplier.strip(), int(qty)"
        self.assertTrue(scrub.overlaps_source(["def parse_line(line):\n    supplier, sku, qty = line.split(';')\n    return 1"], [code]))


if __name__ == "__main__":
    unittest.main()
