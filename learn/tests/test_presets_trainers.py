"""Presets from memory, and the MLX backend's command, stop and resume bookkeeping (with a stand-in for
mlx_lm that writes the files mlx-lm writes; the real mlx-lm run is phase 2)."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

from .helpers import rmtree
from learn import presets
from learn.trainers import supervise
from learn.trainers.mlx_backend import MLXTrainer
from learn.trainers.torch_backend import TorchTrainer

FAKE_MLX = r'''
import os, sys, time
args = sys.argv[1:]
assert args[:2] == ["-m", "mlx_lm.lora"], args
get = lambda f: args[args.index(f) + 1]
run, iters = get("--adapter-path"), int(get("--iters"))
os.makedirs(run, exist_ok=True)
with open(os.path.join(os.path.dirname(run), "calls.txt"), "a") as f:
    f.write(" ".join(args) + "\n")
slow = os.path.exists(os.path.join(os.path.dirname(run), "slow"))
for i in range(1, iters + 1):
    if i % 25 == 0:
        open(os.path.join(run, f"{i:07d}_adapters.safetensors"), "wb").write(b"ckpt")
    if slow:
        time.sleep(0.05)
open(os.path.join(run, "adapters.safetensors"), "wb").write(b"final")
open(os.path.join(run, "adapter_config.json"), "w").write("{}")
'''


class Presets(unittest.TestCase):
    def test_choices(self):
        p8 = presets.choose("mlx", 4, mem_gb=8)
        self.assertTrue(p8["supported"])
        self.assertEqual((p8["layers"], p8["batch"], p8["seq"]), (8, 1, 1024))
        self.assertTrue(p8["stop_serving"] and p8["grad_ckpt"] and p8["estimate"])
        self.assertFalse(presets.choose("mlx", 9, mem_gb=8)["supported"])
        self.assertTrue(presets.choose("mlx", 9, mem_gb=15.8)["supported"])  # a 16 GB Mac reports a little less
        self.assertFalse(presets.choose("mlx", 27, mem_gb=24)["supported"])
        self.assertEqual(presets.choose("mlx", 4, mem_gb=64)["memory_class_gb"], 24)
        self.assertEqual(presets.choose("torch", 9, mem_gb=24)["quant"], "nf4")
        self.assertEqual(presets.choose("torch", 9, mem_gb=48)["quant"], "bf16")
        self.assertFalse(presets.choose("torch", 4, mem_gb=6)["supported"])
        self.assertEqual(presets.choose("torch", 4, mem_gb=23034 / 1024)["memory_class_gb"], 24)  # NVIDIA L4, measured
        self.assertEqual(presets.choose("torch", 4, mem_gb=15360 / 1024)["memory_class_gb"], 16)  # T4

    def test_estimate(self):
        p = presets.choose("mlx", 4, mem_gb=8)
        self.assertAlmostEqual(presets.estimate_minutes(p, p["tps"] * 60 * 10), 10.0)

    def test_this_machine(self):
        mem = presets.total_memory_gb()
        print(f"\n  this machine: {mem and round(mem, 1)} GB, apple silicon {presets.apple_silicon()}, "
              f"mlx preset for 4B: {presets.choose('mlx', 4)}", file=sys.stderr)


class MLX(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.fake = os.path.join(self.dir, "fakepy")
        with open(self.fake, "w") as f:
            f.write(f"#!/bin/sh\nexec {sys.executable} {os.path.join(self.dir, 'fake_mlx.py')} \"$@\"\n")
        os.chmod(self.fake, 0o755)
        with open(os.path.join(self.dir, "fake_mlx.py"), "w") as f:
            f.write(FAKE_MLX)
        self.model = os.path.join(self.dir, "model")
        os.makedirs(self.model)
        self.data = os.path.join(self.dir, "data")
        os.makedirs(self.data)
        self.out = os.path.join(self.dir, "train")
        self.t = MLXTrainer({"model_files": {"mlx_dir": self.model}}, self.fake)
        self.preset = presets.choose("mlx", 4, mem_gb=8)

    def tearDown(self):
        rmtree(self.dir)

    def test_command(self):
        cmd = self.t.command(self.data, os.path.join(self.out, "run-1"), self.preset, 100, resume="/x.safetensors")
        for flag in ("--train", "--mask-prompt", "--grad-checkpoint"):
            self.assertIn(flag, cmd)
        self.assertEqual(cmd[cmd.index("--num-layers") + 1], "8")
        self.assertEqual(cmd[cmd.index("--max-seq-length") + 1], "1024")
        self.assertEqual(cmd[cmd.index("--resume-adapter-file") + 1], "/x.safetensors")
        with open(os.path.join(self.out, "run-1", "lora_config.yaml")) as f:
            self.assertIn("rank: 8", f.read())

    def test_full_run(self):
        res = self.t.train(self.data, self.out, self.preset, n_train=60, should_stop=lambda: False)
        self.assertEqual(res["status"], "done")
        self.assertTrue(os.path.isfile(os.path.join(res["adapter_dir"], "adapters.safetensors")))
        self.assertEqual(self.t.train(self.data, self.out, self.preset, 60, lambda: False)["status"], "done")

    def test_stop_and_resume(self):
        os.makedirs(self.out, exist_ok=True)
        open(os.path.join(self.out, "slow"), "w").close()
        t0 = time.time()
        res = self.t.train(self.data, self.out, self.preset, n_train=300, should_stop=lambda: time.time() - t0 > 1.2)
        self.assertEqual(res["status"], "stopped")
        with open(os.path.join(self.out, "progress.json")) as f:
            prog = json.load(f)
        self.assertGreater(prog["done"], 0)
        self.assertLess(prog["done"], 300)
        self.assertTrue(os.path.isfile(prog["last"]))
        os.remove(os.path.join(self.out, "slow"))
        res = self.t.train(self.data, self.out, self.preset, n_train=300, should_stop=lambda: False)
        self.assertEqual(res["status"], "done")
        with open(os.path.join(self.out, "calls.txt")) as f:
            calls = f.read().splitlines()
        second = calls[-1].split()
        self.assertEqual(int(second[second.index("--iters") + 1]), 300 - prog["done"])
        self.assertEqual(second[second.index("--resume-adapter-file") + 1], prog["last"])

    def test_unavailable_without_model(self):
        ok, why = MLXTrainer({"model_files": {}}, sys.executable).available()
        self.assertFalse(ok)


class Torch(unittest.TestCase):
    def test_config(self):
        t = TorchTrainer({"model_files": {"hf_dir": "/m"}}, sys.executable)
        p = presets.choose("torch", 9, mem_gb=24)
        cfg = t.config("/d", "/o", p)
        self.assertEqual((cfg["quant"], cfg["rank"], cfg["target"]), ("nf4", 16, "text-linear"))
        # The LoRA targets: text-model linear layers only, never the vision tower; optionally the top layers only.
        import re
        from learn.trainers.torch_train import TEXT_TARGETS, target_regex
        rx = target_regex(TEXT_TARGETS)
        self.assertTrue(re.fullmatch(rx, "model.language_model.layers.3.linear_attn.in_proj_qkv"))
        self.assertTrue(re.fullmatch(rx, "model.layers.31.self_attn.q_proj"))
        self.assertFalse(re.fullmatch(rx, "model.visual.blocks.0.attn.qkv"))
        self.assertFalse(re.fullmatch(rx, "model.visual.layers.0.mlp.up_proj"))
        self.assertFalse(re.fullmatch(rx, "model.language_model.layers.3.linear_attn.in_proj_qkv.lora_A"))
        top = target_regex(TEXT_TARGETS, range(24, 32))
        self.assertTrue(re.fullmatch(top, "model.language_model.layers.24.mlp.down_proj"))
        self.assertFalse(re.fullmatch(top, "model.language_model.layers.2.mlp.down_proj"))
        self.assertTrue(t.command("/o/c.json")[1].endswith("torch_train.py"))


class Supervise(unittest.TestCase):
    def test_stop_kills_process_group(self):
        d = tempfile.mkdtemp()
        try:
            t0 = time.time()
            st = supervise([sys.executable, "-c", "import time\ntime.sleep(60)"], os.path.join(d, "log"),
                           lambda: time.time() - t0 > 0.5, poll=0.2, grace=2)
            self.assertEqual(st, "stopped")
            self.assertLess(time.time() - t0, 10)
            self.assertEqual(supervise([sys.executable, "-c", "raise SystemExit(3)"], os.path.join(d, "log"), lambda: False, poll=0.2), "failed")
        finally:
            rmtree(d)

    def test_child_left_by_a_killed_engine_is_stopped_first(self):
        # A trainer whose engine died keeps running in its own session; the next supervise() on the same work
        # must stop it before starting a new one (two trainers would write the same checkpoint folder).
        from learn import procs
        d = tempfile.mkdtemp()
        try:
            script = os.path.join(d, "fake_trainer.py")
            with open(script, "w") as f:
                f.write("import time\ntime.sleep(120)\n")
            orphan = subprocess.Popen([sys.executable, script, "--config", "x"], start_new_session=True)
            pidfile = os.path.join(d, "trainer.pid")
            procs.record(pidfile, orphan.pid, "fake_trainer.py --config")
            st = supervise([sys.executable, "-c", "pass"], os.path.join(d, "log"), lambda: False, poll=0.2, grace=2,
                           pidfile=pidfile)
            self.assertEqual(st, "done")
            self.assertIsNotNone(orphan.poll() if orphan.wait(timeout=10) is not None else None)
            self.assertFalse(os.path.exists(pidfile))
            # A recorded pid that now belongs to an unrelated process is left alone.
            other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"], start_new_session=True)
            procs.record(pidfile, other.pid, "fake_trainer.py --config")
            self.assertFalse(procs.kill_stale(pidfile))
            self.assertIsNone(other.poll())
            other.kill()
            other.wait()
        finally:
            rmtree(d)


if __name__ == "__main__":
    unittest.main()
