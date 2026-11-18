"""Makes a GGUF LoRA adapter match a base GGUF whose converter fused some projections into one tensor.

Why: llama.cpp's convert_hf_to_gguf.py writes the base model's linear-attention input projections as ONE tensor per
layer (`blk.N.attn_qkv_gate` = [in_proj_qkv | in_proj_z] stacked along the output dimension, and
`blk.N.ssm_beta_alpha` = [in_proj_b | in_proj_a]), but convert_lora_to_gguf.py deliberately skips that merge
for adapters and writes `blk.N.attn_qkv` and `blk.N.attn_gate`. llama-server then refuses the adapter
("LoRA tensor 'blk.0.attn_gate.weight' does not exist in base model"). Measured with llama.cpp b12420 and the
Core-1 mini Q4_K_M release (REAL-RUN-linux.md).

The fix is exact. For parts i with LoRA (A_i: r_i x in, B_i: out_i x r_i) the fused weight's update is
    [B_1 A_1; B_2 A_2] = blockdiag(B_1, B_2) [A_1; A_2],
a LoRA of rank r_1 + r_2. llama.cpp scales each tensor by alpha / rank with rank read from the tensor
(llama_adapter_lora_weight::get_scale, rank = b->ne[0]), so each B_i is multiplied by (r_1 + r_2) / r_i to keep
alpha / r_i. A part without a LoRA contributes zero rows. All metadata is copied unchanged.

    python lora_gguf_fuse.py --base model.gguf --lora adapter.gguf --out fused.gguf
Needs numpy and llama.cpp's gguf package (the converter's environment). Prints what it fused as JSON."""
import argparse
import json
import re
import sys

FUSIONS = {"attn_qkv_gate": ("attn_qkv", "attn_gate"), "ssm_beta_alpha": ("ssm_beta", "ssm_alpha")}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--lora", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    import numpy as np
    import gguf

    base = gguf.GGUFReader(a.base)
    base_names = {t.name: t for t in base.tensors}
    lora = gguf.GGUFReader(a.lora)
    tensors = {t.name: np.array(t.data) for t in lora.tensors}

    fused, plan = {}, []
    for name in list(tensors):
        m = re.fullmatch(r"blk\.(\d+)\.(\w+)\.weight\.lora_a", name)
        if not m or f"blk.{m.group(1)}.{m.group(2)}.weight" in base_names:
            continue
        bid, part = m.group(1), m.group(2)
        target = next((f for f, parts in FUSIONS.items() if part in parts and f"blk.{bid}.{f}.weight" in base_names), None)
        if target is None:
            raise SystemExit(f"LoRA tensor blk.{bid}.{part} has no counterpart in the base model")
        plan.append((bid, target))
    for bid, target in sorted(set(plan)):
        parts = FUSIONS[target]
        base_out = base_names[f"blk.{bid}.{target}.weight"].shape[1]  # gguf shape (ne0 = in, ne1 = out)
        A, B, outs, ranks = [], [], [], []
        for p in parts:
            ka, kb = f"blk.{bid}.{p}.weight.lora_a", f"blk.{bid}.{p}.weight.lora_b"
            if ka in tensors:
                A.append(tensors.pop(ka).astype(np.float32))  # (r, in)
                B.append(tensors.pop(kb).astype(np.float32))  # (out, r)
                outs.append(B[-1].shape[0])
                ranks.append(A[-1].shape[0])
            else:
                A.append(None)
                B.append(None)
                outs.append(None)
                ranks.append(0)
        known = sum(o for o in outs if o)
        missing = [i for i, o in enumerate(outs) if o is None]
        if missing:
            if len(missing) != 1:
                raise SystemExit(f"cannot infer the output size of the missing parts of blk.{bid}.{target}")
            outs[missing[0]] = int(base_out) - known
        if sum(outs) != int(base_out):
            raise SystemExit(f"blk.{bid}.{target}: parts give {sum(outs)} outputs, the base has {base_out}")
        r = sum(ranks)
        width = next(x.shape[1] for x in A if x is not None)
        a_f = np.zeros((r, width), np.float32)
        b_f = np.zeros((sum(outs), r), np.float32)
        ro, oo = 0, 0
        for x_a, x_b, o, k in zip(A, B, outs, ranks):
            if k:
                a_f[ro:ro + k] = x_a
                b_f[oo:oo + o, ro:ro + k] = x_b * (r / k)
            ro += k
            oo += o
        fused[f"blk.{bid}.{target}.weight.lora_a"] = a_f
        fused[f"blk.{bid}.{target}.weight.lora_b"] = b_f

    arch = lora.fields["general.architecture"]
    w = gguf.GGUFWriter(a.out, bytes(arch.parts[arch.data[0]]).decode())
    for key, field in lora.fields.items():
        if key.startswith("GGUF.") or key == "general.architecture":
            continue
        vtype = field.types[0]
        if vtype == gguf.GGUFValueType.ARRAY:
            sub = field.types[-1]
            vals = [bytes(field.parts[i]).decode() if sub == gguf.GGUFValueType.STRING else field.parts[i].tolist()[0]
                    for i in field.data]
            w.add_key_value(key, vals, vtype, sub_type=sub)
        elif vtype == gguf.GGUFValueType.STRING:
            w.add_key_value(key, bytes(field.parts[field.data[0]]).decode(), vtype)
        else:
            w.add_key_value(key, field.parts[field.data[0]].tolist()[0], vtype)
    out_dtype = np.float16
    for name, arr in list(tensors.items()) + list(fused.items()):
        w.add_tensor(name, np.ascontiguousarray(arr.astype(out_dtype)))
    w.write_header_to_file()
    w.write_kv_data_to_file()
    w.write_tensors_to_file()
    w.close()
    print(json.dumps({"fused": len(fused) // 2, "kept": len(tensors) // 2, "targets": sorted({t for _, t in plan})}))


if __name__ == "__main__":
    sys.exit(main())
