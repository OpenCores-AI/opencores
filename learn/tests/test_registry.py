"""Adoption, rollback and history integrity."""
import json
import os
import unittest

from .helpers import TempHome
from learn.cli import serve_args
from learn.jsonio import read_jsonl
from learn.registry import Registry, RegistryError


def fake_candidate(home, name, content):
    d = os.path.join(home.dir, "cand-" + name)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "adapter.gguf"), "w") as f:
        f.write(content)
    return d


class RegistryTests(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(pack=False)
        self.reg = Registry(self.h.paths)

    def tearDown(self):
        self.h.cleanup()

    def adopt(self, gen, content=None):
        d = fake_candidate(self.h, gen, content or gen)
        self.reg.install(gen, d, "adapter.gguf", "gguf-lora", {"scores": {}})
        return self.reg.adopt(gen, {"note": gen})

    def test_adopt_sets_active_and_history(self):
        a = self.adopt("gen-0001")
        self.assertEqual(a["generation"], "gen-0001")
        self.assertTrue(os.path.isfile(a["adapter"]))
        self.assertEqual(self.reg.active()["generation"], "gen-0001")
        self.assertEqual([e["kind"] for e in self.reg.history.entries()], ["adopt"])
        self.assertTrue(self.reg.history.verify()["ok"])

    def test_adopt_is_idempotent(self):
        self.adopt("gen-0001")
        self.adopt("gen-0001")
        self.assertEqual(len(self.reg.history.entries()), 1)

    def test_rollback_previous_base_and_named(self):
        self.adopt("gen-0001")
        self.adopt("gen-0002")
        self.adopt("gen-0003")
        self.assertEqual(self.reg.rollback("previous")["generation"], "gen-0002")
        self.assertEqual(self.reg.rollback("previous")["generation"], "gen-0001")
        self.assertIsNone(self.reg.rollback("base")["generation"])
        with self.assertRaises(RegistryError):
            self.reg.rollback("previous")
        self.assertEqual(self.reg.rollback("gen-0003")["generation"], "gen-0003")
        kinds = [e["kind"] for e in self.reg.history.entries()]
        self.assertEqual(kinds, ["adopt"] * 3 + ["rollback"] * 4)
        self.assertTrue(self.reg.history.verify()["ok"])

    def test_cannot_roll_back_to_rejected_or_unknown(self):
        self.adopt("gen-0001")
        self.reg.reject("gen-0002", {})
        with self.assertRaises(RegistryError):
            self.reg.rollback("gen-0002")
        with self.assertRaises(RegistryError):
            self.reg.rollback("gen-0099")

    def test_changed_adapter_file_refused(self):
        a = self.adopt("gen-0001")
        self.adopt("gen-0002")
        with open(a["adapter"], "a") as f:
            f.write("tampered")
        with self.assertRaises(RegistryError):
            self.reg.rollback("gen-0001")
        self.assertEqual(self.reg.active()["generation"], "gen-0002")

    def test_serve_args_checks_hash(self):
        self.assertEqual(serve_args(self.h.paths)["args"], [])
        a = self.adopt("gen-0001")
        self.assertEqual(serve_args(self.h.paths)["args"], ["--lora", a["adapter"]])
        with open(a["adapter"], "a") as f:
            f.write("x")
        out = serve_args(self.h.paths)
        self.assertEqual(out["args"], [])
        self.assertIn("error", out)

    def test_cap_keeps_active(self):
        for i in range(1, 6):
            self.adopt(f"gen-{i:04d}")
        self.reg.rollback("gen-0001")
        removed = self.reg.enforce_cap(2)
        self.assertNotIn("gen-0001", removed)
        self.assertEqual(len(self.reg.stored()), 2)
        self.assertIn("gen-0001", self.reg.stored())

    def test_history_tamper_detection(self):
        self.adopt("gen-0001")
        self.reg.reject("gen-0002", {"scores": {"coding": 0.5}})
        self.adopt("gen-0003")
        path = self.h.paths.history
        with open(path) as f:
            good = f.read()
        rows = read_jsonl(path)

        def write(rs):
            with open(path, "w") as f:
                f.write("".join(json.dumps(r) + "\n" for r in rs))

        edited = [dict(r) for r in rows]
        edited[1]["kind"] = "adopt"
        write(edited)
        self.assertFalse(self.reg.history.verify()["ok"])
        write(rows[:1] + rows[2:])
        self.assertIn("does not follow", " ".join(self.reg.history.verify()["problems"]))
        write([rows[1], rows[0], rows[2]])
        self.assertFalse(self.reg.history.verify()["ok"])
        # A forger who recomputes the hash but has no key fails on the signature.
        import hashlib
        from learn.jsonio import dumps
        forged = [dict(r) for r in rows]
        forged[2]["generation"] = "gen-0009"
        body = {k: v for k, v in forged[2].items() if k not in ("hash", "hmac")}
        forged[2]["hash"] = hashlib.sha256(dumps(body).encode()).hexdigest()
        write(forged)
        problems = self.reg.history.verify()["problems"]
        self.assertTrue(any("signature" in p for p in problems), problems)
        with open(path, "w") as f:
            f.write(good)
        self.assertTrue(self.reg.history.verify()["ok"])

    def test_secret_key_private(self):
        self.adopt("gen-0001")
        self.assertEqual(os.stat(self.h.paths.secret).st_mode & 0o777, 0o600)

    def test_cut_last_line_is_tolerated(self):
        self.adopt("gen-0001")
        with open(self.h.paths.history, "a") as f:
            f.write('{"kind": "adopt", "gen')  # a kill in the middle of a write
        self.adopt("gen-0002")
        self.assertEqual([e["generation"] for e in self.reg.history.entries()], ["gen-0001", "gen-0002"])
        self.assertTrue(self.reg.history.verify()["ok"])


if __name__ == "__main__":
    unittest.main()
