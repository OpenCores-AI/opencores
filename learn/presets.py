"""Training presets chosen from the memory this machine has.

What the documentation states (cited in DESIGN.md):
  - mlx-lm LORA.md: LoRA of Mistral-7B with batch size 1 and 4 layers "should run reasonably fast" on a 32 GB
    machine, about 250 tokens/s on an M1 Max 32 GB. Memory levers: a quantized model (QLoRA), batch size
    2 or 1 with gradient accumulation, fewer layers (8 or 4), shorter examples, --grad-checkpoint.
  - mlx-lm lora.py defaults: rank 8, scale 20, dropout 0, 16 layers, batch 4, max_seq_length 2048,
    learning rate 1e-5, save_every 100.
  - Hugging Face QLoRA post: 33B on one 24 GB GPU, 65B on 46-48 GB; Llama 7B and 13B on a 16 GB T4.
  - PEFT README: LoRA of a 3B model in bf16 took 14.4 GB on an A100 (full fine-tuning 47 GB).
Everything else below (the 8 GB and 16 GB Mac numbers, throughputs on base M-series chips, the minutes)
is an ESTIMATE derived from those figures and from weight sizes (4-bit ~0.55 bytes per parameter with
scales, bf16 2 bytes), marked estimate=True, to be measured in phase 2. A preset never runs a model size
it marks unsupported for the machine."""
import os
import re
import shutil
import subprocess
import sys


def total_memory_gb():
    try:
        if sys.platform == "darwin":
            out = subprocess.run(["sysctl", "-n", "hw.memsize"], capture_output=True, text=True, timeout=3).stdout
            return int(out.strip()) / 2**30
        with open("/proc/meminfo") as f:
            m = re.search(r"MemTotal:\s+(\d+)", f.read())
            return int(m.group(1)) / 2**20 if m else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def gpu_memory_gb():
    """Total memory of the first NVIDIA GPU, or None."""
    if not shutil.which("nvidia-smi"):
        return None
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10).stdout
        return int(out.strip().splitlines()[0]) / 1024
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        return None


def apple_silicon():
    return sys.platform == "darwin" and os.uname().machine == "arm64"


# MLX on Apple Silicon. Key: (unified memory class GB, model size B).
# layers: number of transformer blocks adapted, from the top (-1 = all). tps: training tokens per second.
MLX = {
    (8, 4): dict(layers=8, rank=8, scale=20.0, batch=1, accum=4, seq=1024, grad_ckpt=True, lr=2e-5, stop_serving=True, tps=120),
    (16, 4): dict(layers=16, rank=8, scale=20.0, batch=2, accum=2, seq=2048, grad_ckpt=True, lr=2e-5, stop_serving=True, tps=180),
    (16, 9): dict(layers=8, rank=8, scale=20.0, batch=1, accum=4, seq=1024, grad_ckpt=True, lr=2e-5, stop_serving=True, tps=70),
    (24, 4): dict(layers=16, rank=8, scale=20.0, batch=4, accum=1, seq=2048, grad_ckpt=False, lr=2e-5, stop_serving=False, tps=300),
    (24, 9): dict(layers=16, rank=8, scale=20.0, batch=2, accum=2, seq=2048, grad_ckpt=True, lr=2e-5, stop_serving=True, tps=150),
    (32, 9): dict(layers=16, rank=8, scale=20.0, batch=2, accum=2, seq=2048, grad_ckpt=True, lr=2e-5, stop_serving=False, tps=200),
    (32, 27): dict(layers=8, rank=8, scale=20.0, batch=1, accum=4, seq=1024, grad_ckpt=True, lr=1e-5, stop_serving=True, tps=40),
    (48, 27): dict(layers=16, rank=8, scale=20.0, batch=1, accum=4, seq=2048, grad_ckpt=True, lr=1e-5, stop_serving=False, tps=70),
}

# PyTorch + PEFT on NVIDIA. Key: (VRAM class GB, model size B). quant: "nf4" (QLoRA via bitsandbytes) or "bf16".
TORCH = {
    (8, 4): dict(quant="nf4", rank=8, alpha=16, batch=1, accum=8, seq=1024, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=900),
    (12, 4): dict(quant="nf4", rank=16, alpha=32, batch=2, accum=4, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=1200),
    (12, 9): dict(quant="nf4", rank=8, alpha=16, batch=1, accum=8, seq=1024, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=500),
    (16, 4): dict(quant="bf16", rank=16, alpha=32, batch=2, accum=4, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=1800),
    (16, 9): dict(quant="nf4", rank=16, alpha=32, batch=1, accum=8, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=700),
    # Measured on an L4 (REAL-RUN-linux.md): peak 12.2 GB allocated, 13.9 GB reserved, 284 tokens/s with the
    # reference PyTorch kernels for the base model's linear attention (TPS_FLA with flash-linear-attention).
    (24, 4): dict(quant="bf16", rank=16, alpha=32, batch=4, accum=2, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=False, tps=284,
                  vram_gb=15, measured=True),
    (24, 9): dict(quant="nf4", rank=16, alpha=32, batch=2, accum=4, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=True, tps=1000),
    (24, 27): dict(quant="nf4", rank=8, alpha=16, batch=1, accum=8, seq=1024, grad_ckpt=True, lr=5e-5, stop_serving=True, tps=300),
    (40, 9): dict(quant="bf16", rank=16, alpha=32, batch=4, accum=2, seq=2048, grad_ckpt=True, lr=1e-4, stop_serving=False, tps=2000),
    (40, 27): dict(quant="nf4", rank=16, alpha=32, batch=1, accum=8, seq=2048, grad_ckpt=True, lr=5e-5, stop_serving=True, tps=600),
    (80, 27): dict(quant="bf16", rank=16, alpha=32, batch=2, accum=4, seq=2048, grad_ckpt=True, lr=5e-5, stop_serving=False, tps=1200),
}

DOC_FACTS = [
    ("mlx-lm LORA.md", "Mistral-7B, batch 1, 4 layers: ~250 tokens/s on M1 Max 32 GB",
     "https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/LORA.md"),
    ("mlx-lm lora.py", "defaults rank 8, scale 20, 16 layers, batch 4, seq 2048, lr 1e-5",
     "https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/lora.py"),
    ("HF QLoRA blog", "33B on a 24 GB GPU, 65B on 46-48 GB; 7B and 13B on a 16 GB T4",
     "https://huggingface.co/blog/4bit-transformers-bitsandbytes"),
    ("PEFT README", "3B LoRA bf16: 14.4 GB GPU on A100 (full fine-tune 47 GB)", "https://github.com/huggingface/peft"),
]


def _pick(table, mem, size):
    classes = sorted({c for c, s in table if s == size})
    best = None
    for c in classes:
        # A card sold as "24 GB" reports less: NVIDIA L4 and A10G 22.5 GiB, RTX 4090 24.0, T4 15.0 (16 GB class).
        if mem is not None and mem >= c * 0.92:
            best = c
    return (best, table[(best, size)]) if best is not None else (None, None)


def choose(backend, size_b, mem_gb=None):
    """Returns the preset dict (with estimate flags) or {"supported": False, "reason": ...}."""
    size = 4 if size_b and size_b <= 5 else 9 if size_b and size_b <= 12 else 27
    if backend == "mlx":
        mem = mem_gb if mem_gb is not None else total_memory_gb()
        cls, p = _pick(MLX, mem, size)
        kind = "unified memory"
    elif backend == "torch":
        mem = mem_gb if mem_gb is not None else gpu_memory_gb()
        cls, p = _pick(TORCH, mem, size)
        kind = "GPU memory"
    elif backend == "mock":
        return {"supported": True, "backend": "mock", "size_b": size, "seq": 2048, "stop_serving": False, "tps": 10_000,
                "estimate": True, "memory_class_gb": None}
    else:
        return {"supported": False, "reason": f"unknown backend {backend}"}
    if p is None:
        return {"supported": False, "backend": backend, "size_b": size, "memory_gb": mem,
                "reason": f"{size}B needs more {kind} than this machine has ({mem and round(mem, 1)} GB)"}
    out = dict(p)
    out.update(supported=True, backend=backend, size_b=size, memory_gb=mem and round(mem, 1), memory_class_gb=cls,
               estimate=not p.get("measured", False),
               note="memory fit and speed are estimates from the cited documentation; measured in phase 2")
    return out


def estimate_minutes(preset, train_tokens, epochs=1):
    return round(train_tokens * epochs / max(1, preset["tps"]) / 60.0, 1)
