"""Task origins recorded for contribution tiers (verify.origin_of, experience.failed_origins) and the engine's
contribution hook at finish."""
import json
import os
import tempfile
import unittest

from learn.experience import failed_origins
from learn.verify import origin_of


class Origins(unittest.TestCase):
    def test_origin_of(self):
        self.assertEqual(origin_of({"kind": "topic", "source": "self"}), "model")
        self.assertEqual(origin_of({"kind": "practice", "source": "self", "origin": "model"}), "model")
        self.assertEqual(origin_of({"kind": "practice", "source": "self"}), "user")
        self.assertEqual(origin_of({"kind": "user", "source": "user"}), "user")

    def test_failed_origins(self):
        d = tempfile.mkdtemp()
        with open(os.path.join(d, "failed.jsonl"), "w") as f:
            for r in ({"task": "a", "origin": "model"}, {"task": "b", "origin": "user"}, {"task": "c"}):
                f.write(json.dumps(r) + "\n")
        self.assertEqual(failed_origins(d), {"a": "model", "b": "user", "c": "user"})

    def test_engine_calls_contribute_collect_guarded(self):
        src = open(os.path.join(os.path.dirname(__file__), "..", "engine.py")).read()
        i = src.index("contribute.collect(self.paths)")
        self.assertIn("except Exception", src[i:i + 200])
        self.assertLess(i, src.index("shutil.rmtree(self.paths.work(gen)"))


if __name__ == "__main__":
    unittest.main()
