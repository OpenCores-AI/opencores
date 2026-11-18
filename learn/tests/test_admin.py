"""Housekeeping used by the app: model names, learning packs (auto-install, build, placeholder refusal),
forgetting everything, backend setup, default hooks, and the stricter suite rule being on by default."""
import json
import os
import sys
import tempfile
import unittest

from .helpers import TempHome, quiet_env, rmtree
from learn import admin, settings as settings_mod
from learn.engine import Engine
from learn.jsonio import read_json
from learn.registry import Registry
from learn.suite import Pack, PackError
from learn.testing import AREAS, MockProvider, MockTrainer, health_items, make_mock_settings, replay_rows, synthetic_items


class Names(unittest.TestCase):
    def test_model_name(self):
        self.assertEqual(admin.model_name("/m/Core-1-mini-Q4_K_M.gguf"), "Core-1-mini")
        self.assertEqual(admin.model_name("Core-1-Q8_0.gguf"), "Core-1")
        self.assertEqual(admin.model_name("Core-1-mini-MLX-4bit"), "Core-1-mini")
        self.assertEqual(admin.model_name("Core-1-mini-F16.gguf"), "Core-1-mini")
        self.assertIsNone(admin.model_name(""))

    def test_llama_build_tag(self):
        # Homebrew's llama-server prints a dotted version and the build number: the build number is the tag.
        self.assertEqual(admin.parse_build_tag("version: 1.0.0 (build 12359, commit b1b770d90)\nbuilt with AppleClang"), "b12359")
        self.assertEqual(admin.parse_build_tag("version: 4589 (abc1234)\nbuilt with cc"), "b4589")
        self.assertIsNone(admin.parse_build_tag("version: 1.0.0 (abc1234)"))
        self.assertIsNone(admin.parse_build_tag(""))
        d = tempfile.mkdtemp()
        try:
            exe = os.path.join(d, "llama-server")
            with open(exe, "w") as f:
                f.write("#!/bin/sh\necho 'version: 1.0.0 (build 12359, commit b1b770d90)' >&2\n")
            os.chmod(exe, 0o755)
            h = TempHome(settings={}, pack=False)
            try:
                self.assertEqual(admin.llama_build_tag(h.paths, {"hooks": {"eval_server": [exe]}}), "b12359")
            finally:
                h.cleanup()
        finally:
            rmtree(d)


class Packs(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(settings={}, pack=False)
        self.dir = tempfile.mkdtemp()

    def tearDown(self):
        self.h.cleanup()
        rmtree(self.dir)

    def write(self, name, rows):
        p = os.path.join(self.dir, name)
        with open(p, "w") as f:
            f.write("".join(json.dumps(r) + "\n" for r in rows))
        return p

    def build(self, out, per_area=12, **kw):
        return admin.pack_build("Core-9", 4, self.write("suite.jsonl", synthetic_items(per_area)), self.write("health.jsonl", health_items()),
                                self.write("replay.jsonl", replay_rows()), out, min_per_area=10, **kw)

    def test_build_validates_and_installs(self):
        out = os.path.join(self.dir, "Core-9")
        info = self.build(out)
        self.assertEqual(info["suite_items"], 48)
        self.assertEqual(sorted(Pack(out).areas), sorted(AREAS))
        self.assertEqual(Pack(out).health_min_pass, 2)
        with self.assertRaises(PackError) as e:
            self.build(os.path.join(self.dir, "small"), per_area=5)
        self.assertIn("at least 10 needed", str(e.exception))
        bad = self.write("bad.jsonl", synthetic_items(12) + [{"id": "x", "area": "coding", "kind": "code_tests", "prompt": "p"}])
        with self.assertRaises(PackError):
            admin.pack_build("Core-9", 4, bad, None, None, os.path.join(self.dir, "bad"), min_per_area=10)

    def test_auto_installs_the_matching_pack_and_removes_others(self):
        out = os.path.join(admin.PACKS_DIR, "Test-Model-xyz")
        try:
            self.build(out)
            with open(self.h.paths.app_config, "w") as f:
                json.dump({"modelPath": "/models/Test-Model-xyz-Q4_K_M.gguf"}, f)
            res = admin.pack_auto(self.h.paths)
            self.assertTrue(res["installed"] and res["changed"])
            self.assertFalse(admin.pack_auto(self.h.paths)["changed"])
            with open(self.h.paths.app_config, "w") as f:
                json.dump({"modelPath": "/models/Other-1-Q4_K_M.gguf"}, f)
            res = admin.pack_auto(self.h.paths)
            self.assertEqual((res["installed"], res["model"]), (False, "Other-1"))
            self.assertFalse(os.path.exists(self.h.paths.pack), "a pack for another model is removed")
        finally:
            rmtree(out)

    def test_placeholder_is_kept_without_a_model_and_dropped_with_one(self):
        from learn.suite import install
        install(os.path.join(admin.PACKS_DIR, "placeholder"), self.h.paths.pack)
        self.assertTrue(admin.pack_auto(self.h.paths)["placeholder"])
        with open(self.h.paths.app_config, "w") as f:
            json.dump({"modelPath": "/models/Model-Without-Pack-Q4_K_M.gguf"}, f)
        self.assertFalse(admin.pack_auto(self.h.paths)["installed"])
        self.assertFalse(os.path.exists(self.h.paths.pack))

    def test_shipped_placeholder_is_marked(self):
        p = Pack(os.path.join(admin.PACKS_DIR, "placeholder"))
        p.verify()
        self.assertTrue(p.manifest["placeholder"])


class PlaceholderRefused(unittest.TestCase):
    def test_real_backend_refuses_placeholder(self):
        h = TempHome(settings={**make_mock_settings(), "train": {"backend": "mlx"}}, pack=False)
        try:
            from learn.suite import install
            install(os.path.join(admin.PACKS_DIR, "placeholder"), h.paths.pack)
            with quiet_env(h):
                res = Engine(h.paths, provider=MockProvider([], {}), trainer=MockTrainer()).run()
            self.assertEqual(res["status"], "error")
            self.assertIn("placeholder", res["error"])
        finally:
            h.cleanup()


class Forget(unittest.TestCase):
    def test_forget_removes_everything_learned(self):
        h = TempHome(settings=make_mock_settings({a: 0.5 for a in AREAS}, {**{a: 0.5 for a in AREAS}, "coding": 0.97}), per_area=24)
        try:
            with quiet_env(h):
                pack = Pack(h.paths.pack)
                eng = Engine(h.paths, provider=MockProvider(pack.suite() + pack.health(), {a: 0.5 for a in AREAS}),
                             trainer=MockTrainer({**{a: 0.5 for a in AREAS}, "coding": 0.97}))
                self.assertEqual(eng.run()["outcome"], "adopted")
                self.assertEqual(Registry(h.paths).active()["generation"], "gen-0001")
                res = admin.forget(h.paths, eng.serving)
            self.assertEqual(res["was_active"], "gen-0001")
            self.assertEqual(sorted(os.listdir(h.paths.root)), ["lock", "pack"])
            self.assertIsNone(Registry(h.paths).active()["generation"])
            self.assertEqual(Registry(h.paths).history.entries(), [])
            self.assertFalse(settings_mod.load(h.paths)["enabled"])
        finally:
            h.cleanup()


class Setup(unittest.TestCase):
    def test_plan_and_run_with_a_stand_in(self):
        h = TempHome(settings={}, pack=False)
        try:
            s = settings_mod.load(h.paths)
            plan = admin.setup(h.paths, s, "mlx", dry_run=True)
            self.assertTrue(plan["commands"][0][-1].endswith("venv"))
            self.assertIn("requirements-mlx.txt", plan["commands"][-1][-1])
            self.assertFalse(admin.setup_state(h.paths, s, "mlx")["ready"])
            self.assertTrue(admin.setup_state(h.paths, s, "mock")["ready"])
            self.assertEqual(admin.setup_state(h.paths, s, None)["state"], "unsupported")
            # A stand-in interpreter: "-m venv" creates venv/bin/python as a copy of this stand-in; pip calls succeed.
            fake = os.path.join(h.dir, "fakepy")
            with open(fake, "w") as f:
                f.write("#!/bin/sh\nif [ \"$1\" = -m ] && [ \"$2\" = venv ]; then mkdir -p \"$3/bin\"; cp \"$0\" \"$3/bin/python\"; fi\n"
                        f"echo \"$@\" >> '{h.dir}/calls'\nexit 0\n")
            os.chmod(fake, 0o755)
            s["train"]["base_python"] = fake
            s["convert"]["auto"] = False  # no download of the llama.cpp converter in a test
            res = admin.setup(h.paths, s, "mlx")
            self.assertTrue(res["ready"])
            s2 = settings_mod.load(h.paths)
            self.assertEqual(s2["train"]["python"], os.path.join(h.paths.root, "venv", "bin", "python"))
            self.assertTrue(admin.setup_state(h.paths, s2, "mlx")["ready"])
            with open(os.path.join(h.dir, "calls")) as f:
                calls = f.read().splitlines()
            self.assertEqual(len(calls), 4)  # venv, pip present?, pip upgrade, requirements
            self.assertIn("--version", calls[1])
            # Run again: the venv is reused, and a setup killed in the middle shows as interrupted, not running.
            res = admin.setup(h.paths, s, "mlx")
            self.assertTrue(res["ready"])
            from learn.jsonio import atomic_write_json
            atomic_write_json(h.paths.p("setup.json"), {"state": "running", "backend": "mlx", "pid": 999999999})
            self.assertEqual(admin.setup_state(h.paths, s2, "mlx")["state"], "interrupted")
        finally:
            h.cleanup()


class Defaults(unittest.TestCase):
    def test_suite_agreement_on_and_app_hooks(self):
        h = TempHome(settings={}, pack=False)
        try:
            with open(h.paths.app_config, "w") as f:
                json.dump({"modelPath": "/m/Core-1-mini-Q4_K_M.gguf"}, f)
            s = settings_mod.load(h.paths)
            self.assertTrue(s["practice"]["require_suite_agreement"])
            self.assertEqual(s["hooks"]["stop_serving"][1:], ["model", "stop"])
            self.assertTrue(s["hooks"]["reload_serving"][0].endswith(os.path.join("bin", "opencores")))
            self.assertEqual(s["model_files"]["gguf"], "/m/Core-1-mini-Q4_K_M.gguf")
            mock = make_mock_settings()
            h.write_settings(mock)
            self.assertIsNone(settings_mod.load(h.paths)["hooks"]["stop_serving"], "mock mode never touches the real server")
        finally:
            h.cleanup()


if __name__ == "__main__":
    unittest.main()
