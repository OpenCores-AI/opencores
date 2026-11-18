"""LoRA with mlx-lm on Apple Silicon, on the MLX 4-bit model (QLoRA: mlx-lm trains LoRA on a quantized model
when --model points to one; LORA.md).

Command (flags from mlx_lm/lora.py, checked 2026-11-15):
  python -m mlx_lm.lora --model <mlx_dir> --train --data <data_dir> --adapter-path <run_dir>
         --iters N --batch-size B --num-layers L --max-seq-length S --learning-rate LR --mask-prompt
         --grad-accumulation-steps A --save-every K [--grad-checkpoint] [--resume-adapter-file F] -c config.yaml
config.yaml carries lora_parameters (rank, scale, dropout), which have no command-line flags.

Resume: mlx-lm saves adapters.safetensors and, every save_every iterations, a numbered checkpoint. A stopped
run resumes with --resume-adapter-file <latest checkpoint> and --iters <remaining>, in a new run folder.
The optimizer state is not saved by mlx-lm, so a resumed run restarts Adam's moments: acceptable for a
small adapter, and measured in phase 2. TO VERIFY IN PHASE 2: the checkpoint file name pattern
(assumed NNNNNNN_adapters.safetensors), and whether --iters counts batches or optimizer steps when
--grad-accumulation-steps > 1 (assumed batches)."""
import math
import os
import re
import shutil

from ..jsonio import atomic_write_json, read_json
from . import python_has, supervise

CKPT = re.compile(r"^(\d+)_adapters\.safetensors$")


class MLXTrainer:
    name = "mlx"
    output_format = "mlx-adapter"

    def __init__(self, settings, python):
        self.settings, self.python = settings, python
        self.model_dir = (settings.get("model_files") or {}).get("mlx_dir")

    def available(self):
        if not self.model_dir or not os.path.isdir(self.model_dir):
            return False, "the MLX 4-bit model is not installed (settings.model_files.mlx_dir)"
        if not python_has(self.python, "mlx_lm"):
            return False, "mlx-lm is not installed (learn/requirements-mlx.txt)"
        return True, ""

    @staticmethod
    def total_iters(n_train, preset, epochs=1):
        return max(1, math.ceil(n_train * epochs / preset["batch"]))

    def command(self, data_dir, run_dir, preset, iters, resume=None):
        cfg = os.path.join(run_dir, "lora_config.yaml")
        os.makedirs(run_dir, exist_ok=True)
        with open(cfg, "w") as f:
            f.write("lora_parameters:\n"
                    f"  rank: {int(preset['rank'])}\n"
                    f"  scale: {float(preset['scale'])}\n"
                    "  dropout: 0.0\n")
        cmd = [self.python, "-m", "mlx_lm.lora", "--model", self.model_dir, "--train", "--data", data_dir,
               "--adapter-path", run_dir, "--iters", str(iters), "--batch-size", str(preset["batch"]),
               "--num-layers", str(preset["layers"]), "--max-seq-length", str(preset["seq"]),
               "--learning-rate", str(preset["lr"]), "--mask-prompt",
               "--grad-accumulation-steps", str(preset.get("accum", 1)), "--save-every", "25",
               "--steps-per-eval", str(max(50, iters)), "--seed", "0", "-c", cfg]
        if preset.get("grad_ckpt"):
            cmd.append("--grad-checkpoint")
        if resume:
            cmd += ["--resume-adapter-file", resume]
        return cmd

    def train(self, data_dir, out_dir, preset, n_train, should_stop, epochs=1):
        prog_path = os.path.join(out_dir, "progress.json")
        prog = read_json(prog_path, {}) or {}
        total = prog.get("total") or self.total_iters(n_train, preset, epochs)
        done = prog.get("done", 0)
        final = os.path.join(out_dir, "final")
        if os.path.isfile(os.path.join(final, "adapters.safetensors")):
            return {"status": "done", "adapter_dir": final, "format": self.output_format}
        run = prog.get("runs", 0) + 1
        run_dir = os.path.join(out_dir, f"run-{run}")
        if os.path.exists(run_dir):
            shutil.rmtree(run_dir)
        atomic_write_json(prog_path, {**prog, "total": total, "done": done, "runs": run})
        cmd = self.command(data_dir, run_dir, preset, total - done, prog.get("last"))
        status = supervise(cmd, os.path.join(out_dir, "train.log"), should_stop, env=_env(),
                           pidfile=os.path.join(out_dir, "trainer.pid"))
        if status == "done" and os.path.isfile(os.path.join(run_dir, "adapters.safetensors")):
            tmp = final + ".tmp"
            if os.path.exists(tmp):
                shutil.rmtree(tmp)
            os.makedirs(tmp)
            for name in ("adapters.safetensors", "adapter_config.json"):
                shutil.copy2(os.path.join(run_dir, name), os.path.join(tmp, name))
            os.replace(tmp, final)
            atomic_write_json(prog_path, {"total": total, "done": total, "runs": run, "last": None})
            return {"status": "done", "adapter_dir": final, "format": self.output_format}
        # Stopped or failed: keep the newest checkpoint of this run, if any, for the next window.
        ck = sorted((int(m.group(1)), n) for n in os.listdir(run_dir) if (m := CKPT.match(n))) if os.path.isdir(run_dir) else []
        if ck:
            it, name = ck[-1]
            keep = os.path.join(out_dir, f"resume-{run}.safetensors")
            shutil.copy2(os.path.join(run_dir, name), keep)
            atomic_write_json(prog_path, {"total": total, "done": min(total, done + it), "runs": run, "last": keep})
        return {"status": "stopped" if status == "stopped" else "failed", "log": os.path.join(out_dir, "train.log")}


def _env():
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "LANG", "TMPDIR", "HF_HOME")}
    env["HF_HUB_OFFLINE"] = "1"  # the model is local; never download during learning
    env["TOKENIZERS_PARALLELISM"] = "false"
    return env
