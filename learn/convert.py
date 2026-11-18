"""Turning a trained adapter into what the model server loads.

Paths (sources in DESIGN.md, section "Serving"):
  torch -> PEFT folder -> llama.cpp convert_lora_to_gguf.py --base <hf config dir> -> adapter.gguf -> llama-server --lora
  mlx   -> mlx_to_peft() below -> the same llama.cpp conversion -> adapter.gguf
           (or, without conversion, mlx_lm.server --adapter-path <folder>)

mlx_to_peft: mlx-lm's LoRALinear computes  y = x W^T + scale * (x @ lora_a) @ lora_b  with lora_a of shape
(in, r) and lora_b of shape (r, out). PEFT computes  y = x W^T + (lora_alpha / r) * x A^T B^T  with
lora_A.weight (r, in) and lora_B.weight (out, r). So A = lora_a^T, B = lora_b^T, lora_alpha = scale * r.
Tensor names: "<module path>.lora_a" -> "base_model.model.<module path>.lora_A.weight". convert_lora_to_gguf.py
strips "base_model.model." and maps the rest with the base architecture's tensor map, so the module path
must match the Hugging Face checkpoint's names. TO VERIFY IN PHASE 2 for the base model: the MLX module paths
(a vision-language checkpoint may nest the text model, e.g. "language_model.model.layers..."), llama.cpp
LoRA support for its linear-attention layers, and the numerical match (llama-server with the converted
adapter vs mlx_lm.generate with the original, same greedy prompt).

The safetensors reader/writer below is the plain format (8-byte little-endian header length, JSON header,
raw buffer); transposition moves elements as bytes, so any dtype is handled without numpy."""
import json
import os
import struct
import subprocess

from .jsonio import atomic_write_json, read_json

DTYPE_SIZE = {"F64": 8, "F32": 4, "F16": 2, "BF16": 2, "I64": 8, "I32": 4, "I16": 2, "I8": 1, "U8": 1, "BOOL": 1}


class ConvertError(Exception):
    pass


def read_safetensors(path):
    with open(path, "rb") as f:
        n = struct.unpack("<Q", f.read(8))[0]
        header = json.loads(f.read(n))
        buf = f.read()
    meta = header.pop("__metadata__", None) or {}
    tensors = {}
    for name, h in header.items():
        a, b = h["data_offsets"]
        tensors[name] = (h["dtype"], list(h["shape"]), buf[a:b])
    return tensors, meta


def write_safetensors(path, tensors, meta=None):
    header, chunks, off = {}, [], 0
    for name in sorted(tensors):
        dtype, shape, data = tensors[name]
        header[name] = {"dtype": dtype, "shape": shape, "data_offsets": [off, off + len(data)]}
        chunks.append(data)
        off += len(data)
    if meta:
        header["__metadata__"] = {k: str(v) for k, v in meta.items()}
    hb = json.dumps(header, separators=(",", ":")).encode()
    hb += b" " * ((8 - len(hb) % 8) % 8)
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(struct.pack("<Q", len(hb)))
        f.write(hb)
        for c in chunks:
            f.write(c)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def transpose2d(data, shape, dtype):
    rows, cols = shape
    es = DTYPE_SIZE[dtype]
    if len(data) != rows * cols * es:
        raise ConvertError("tensor size does not match its shape")
    mv = memoryview(data)
    out = bytearray(len(data))
    k = 0
    for j in range(cols):
        for i in range(rows):
            s = (i * cols + j) * es
            out[k:k + es] = mv[s:s + es]
            k += es
    return bytes(out), [cols, rows]


def mlx_to_peft(mlx_dir, out_dir, base_model="", strip_prefixes=()):
    """Converts an mlx-lm LoRA adapter folder (adapters.safetensors + adapter_config.json) to a PEFT folder
    (adapter_model.safetensors + adapter_config.json). Returns the PEFT config written."""
    cfg = read_json(os.path.join(mlx_dir, "adapter_config.json")) or {}
    lp = cfg.get("lora_parameters") or {}
    if cfg.get("fine_tune_type", "lora") != "lora":
        raise ConvertError(f"only LoRA adapters can be converted, not {cfg.get('fine_tune_type')}")
    tensors, _ = read_safetensors(os.path.join(mlx_dir, "adapters.safetensors"))
    out, modules, rank = {}, set(), None
    for name, (dtype, shape, data) in tensors.items():
        if name.endswith(".lora_a"):
            kind = "lora_A"
        elif name.endswith(".lora_b"):
            kind = "lora_B"
        else:
            raise ConvertError(f"unexpected tensor in the MLX adapter: {name}")
        if len(shape) != 2:
            raise ConvertError(f"{name}: expected a matrix")
        path = name.rsplit(".", 1)[0]
        for p in strip_prefixes:
            if path.startswith(p):
                path = path[len(p):]
        data, shape = transpose2d(data, shape, dtype)
        if kind == "lora_A":
            r = shape[0]
            if rank not in (None, r):
                raise ConvertError("adapters with different ranks per module are not supported")
            rank = r
        out[f"base_model.model.{path}.{kind}.weight"] = (dtype, shape, data)
        modules.add(path.rsplit(".", 1)[-1])
    if rank is None:
        raise ConvertError("no LoRA tensors found")
    if lp.get("rank") not in (None, rank):
        raise ConvertError(f"adapter_config rank {lp.get('rank')} does not match the tensors ({rank})")
    scale = float(lp.get("scale", 20.0))
    os.makedirs(out_dir, exist_ok=True)
    write_safetensors(os.path.join(out_dir, "adapter_model.safetensors"), out, {"format": "pt"})
    peft = {"peft_type": "LORA", "task_type": "CAUSAL_LM", "r": rank, "lora_alpha": scale * rank,
            "lora_dropout": 0.0, "bias": "none", "fan_in_fan_out": False, "target_modules": sorted(modules),
            "base_model_name_or_path": base_model, "inference_mode": True}
    atomic_write_json(os.path.join(out_dir, "adapter_config.json"), peft, mode=0o644)
    return peft


def gguf_command(llama_cpp_dir, python, peft_dir, hf_config_dir, out_file):
    """The documented llama.cpp conversion (convert_lora_to_gguf.py: PEFT folder in, --base = folder with the
    base model's config, --outtype f16)."""
    script = os.path.join(llama_cpp_dir, "convert_lora_to_gguf.py")
    return [python, script, "--base", hf_config_dir, "--outtype", "f16", "--outfile", out_file, peft_dir]


FUSE_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "trainers", "lora_gguf_fuse.py")


def peft_to_gguf(llama_cpp_dir, python, peft_dir, hf_config_dir, out_file, timeout=1800, base_gguf=None):
    """PEFT folder -> GGUF LoRA with llama.cpp's converter, then (when the base GGUF is known) the tensors the
    base model's converter fused, such as the base model's attn_qkv_gate, are fused in the adapter too
    (trainers/lora_gguf_fuse.py); without that step llama-server refuses the adapter."""
    if not llama_cpp_dir or not os.path.isfile(os.path.join(llama_cpp_dir, "convert_lora_to_gguf.py")):
        raise ConvertError("llama.cpp's convert_lora_to_gguf.py is not available (settings.convert.llama_cpp_dir)")
    if not hf_config_dir or not os.path.isfile(os.path.join(hf_config_dir, "config.json")):
        raise ConvertError("the base model's config.json is not available (pack hf_config_dir)")
    raw = out_file + ".raw.tmp"
    cmd = gguf_command(llama_cpp_dir, python, peft_dir, hf_config_dir, raw)
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if p.returncode != 0 or not os.path.isfile(raw):
        raise ConvertError("convert_lora_to_gguf.py failed: " + (p.stdout + p.stderr)[-800:])
    if base_gguf and os.path.isfile(base_gguf):
        p = subprocess.run([python, FUSE_SCRIPT, "--base", base_gguf, "--lora", raw, "--out", out_file + ".tmp"],
                           capture_output=True, text=True, timeout=timeout)
        if p.returncode != 0 or not os.path.isfile(out_file + ".tmp"):
            raise ConvertError("fusing the adapter for the base model failed: " + (p.stdout + p.stderr)[-800:])
        os.remove(raw)
    else:
        os.replace(raw, out_file + ".tmp")
    os.replace(out_file + ".tmp", out_file)
    return out_file
