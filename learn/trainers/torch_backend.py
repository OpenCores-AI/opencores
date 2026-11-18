"""LoRA with PyTorch + PEFT on NVIDIA (Linux). 4-bit NF4 (QLoRA, bitsandbytes) or bf16 depending on VRAM
(presets.TORCH). The work happens in torch_train.py, a separate script run by the engine's chosen Python, so
the engine itself never imports torch. Phase 1 builds and tests the command and configuration only; the
script is exercised on a real GPU in phase 2."""
import os
import shutil

from ..jsonio import atomic_write_json, read_json
from . import python_has, supervise

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "torch_train.py")


def gpu_free_gb():
    import subprocess
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10).stdout
        return int(out.strip().splitlines()[0]) / 1024
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        return None


class TorchTrainer:
    name = "torch"
    output_format = "peft-adapter"

    def __init__(self, settings, python):
        self.settings, self.python = settings, python
        self.model_dir = (settings.get("model_files") or {}).get("hf_dir")

    def available(self):
        if not self.model_dir or not os.path.isdir(self.model_dir):
            return False, "the merged safetensors model is not installed (settings.model_files.hf_dir)"
        for mod in ("torch", "transformers", "peft"):
            if not python_has(self.python, mod):
                return False, f"{mod} is not installed (learn/requirements-torch.txt)"
        return True, ""

    def config(self, data_dir, out_dir, preset, epochs=1):
        # target "text-linear": the text model's linear layers (torch_train.TEXT_TARGETS), never a vision tower;
        # top_layers limits LoRA to the last N decoder layers (None: all).
        return {"model": self.model_dir, "data_dir": data_dir, "out_dir": out_dir, "quant": preset["quant"],
                "rank": preset["rank"], "alpha": preset["alpha"], "dropout": 0.0, "target": "text-linear",
                "top_layers": preset.get("top_layers"),
                "batch": preset["batch"], "accum": preset["accum"], "seq": preset["seq"], "lr": preset["lr"],
                "epochs": epochs, "grad_ckpt": preset["grad_ckpt"], "save_every": 25, "seed": 0}

    def command(self, cfg_path):
        return [self.python, SCRIPT, "--config", cfg_path]

    def train(self, data_dir, out_dir, preset, n_train, should_stop, epochs=1):
        final = os.path.join(out_dir, "final")
        if os.path.isfile(os.path.join(final, "adapter_model.safetensors")):
            return {"status": "done", "adapter_dir": final, "format": self.output_format}
        os.makedirs(out_dir, exist_ok=True)
        need = preset.get("vram_gb")
        free = gpu_free_gb()
        if need and free is not None and free < need:
            # Another program holds the GPU: wait for the next window instead of failing (two failures end the
            # generation; measured: a 4B bf16 run next to the app's server needs about 14 GB).
            return {"status": "stopped", "reason": f"the GPU is busy ({free:.1f} GB free, {need} GB needed)"}
        cfg_path = os.path.join(out_dir, "torch_config.json")
        if not read_json(cfg_path):
            atomic_write_json(cfg_path, self.config(data_dir, out_dir, preset, epochs))
        env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "LANG", "TMPDIR", "CUDA_VISIBLE_DEVICES", "HF_HOME",
                                                           "TRITON_CACHE_DIR")}
        env.update(HF_HUB_OFFLINE="1", TOKENIZERS_PARALLELISM="false", PYTORCH_CUDA_ALLOC_CONF="expandable_segments:True")
        status = supervise(self.command(cfg_path), os.path.join(out_dir, "train.log"), should_stop, env=env,
                           pidfile=os.path.join(out_dir, "trainer.pid"))
        if status == "done" and os.path.isfile(os.path.join(final, "adapter_model.safetensors")):
            return {"status": "done", "adapter_dir": final, "format": self.output_format}
        if status == "done":
            status = "failed"
        tmp = final + ".tmp"
        if os.path.exists(tmp):
            shutil.rmtree(tmp)
        return {"status": status, "log": os.path.join(out_dir, "train.log")}
