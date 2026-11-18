"""LoRA training with transformers + PEFT (+ bitsandbytes for 4-bit). Run by the engine as a child process:
    python torch_train.py --config <out_dir>/torch_config.json
Loss on the assistant turns only. Saves the adapter, the optimizer and the scheduler every `save_every`
optimizer steps into <out_dir>/ckpt with progress.json; on restart it loads all three and skips the steps
already done (the data order is fixed by the seed), so a resumed run continues the same optimisation.
The finished adapter goes to <out_dir>/final; measurements (peak GPU memory, tokens per second) go to
<out_dir>/stats.json.
Requires: learn/requirements-torch.txt. First run on a real GPU: REAL-RUN-linux.md."""
import argparse
import json
import math
import os
import random
import re
import shutil
import signal
import time

# The text model's linear layers, as in the cloud training of Core-1 (the base model: full attention q/k/v/o, the
# linear-attention (Gated DeltaNet) in_proj_qkv / in_proj_z / out_proj, and the MLP). A vision tower, when
# the checkpoint has one, is excluded: llama.cpp keeps it in a separate projector file and the LoRA converter
# cannot map it.
TEXT_TARGETS = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj", "in_proj_qkv",
                "in_proj_z", "out_proj"]


def target_regex(names, layers=None):
    """PEFT target_modules as a regular expression (full match): the named linear layers of the text model,
    not of a vision tower; optionally only the given decoder layer numbers."""
    layer = r"\d+" if layers is None else "(?:" + "|".join(str(i) for i in sorted(layers)) + ")"
    return r"^(?!.*(?:visual|vision)).*\.layers\.%s\..*\.(?:%s)$" % (layer, "|".join(map(re.escape, names)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    cfg = json.load(open(ap.parse_args().config))

    import torch
    from peft import LoraConfig, PeftModel, get_peft_model, prepare_model_for_kbit_training
    from transformers import AutoModelForCausalLM, AutoTokenizer

    stop = {"now": False}
    signal.signal(signal.SIGTERM, lambda *_: stop.update(now=True))
    parent = os.getppid()  # if the engine dies (kill -9), save at the next step and exit instead of running on
    random.seed(cfg["seed"])
    torch.manual_seed(cfg["seed"])
    out = cfg["out_dir"]
    ckpt, prog_path = os.path.join(out, "ckpt"), os.path.join(out, "progress.json")
    prog = json.load(open(prog_path)) if os.path.exists(prog_path) and os.path.isdir(ckpt) else {"step": 0}
    t_load = time.time()

    tok = AutoTokenizer.from_pretrained(cfg["model"])
    kw = {"dtype": torch.bfloat16, "device_map": {"": 0}}
    if cfg["quant"] == "nf4":
        from transformers import BitsAndBytesConfig
        kw["quantization_config"] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                                       bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
    model = AutoModelForCausalLM.from_pretrained(cfg["model"], **kw)
    model.config.use_cache = False
    if cfg["quant"] == "nf4":
        model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=cfg["grad_ckpt"],
                                                gradient_checkpointing_kwargs={"use_reentrant": False})
    elif cfg["grad_ckpt"]:
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
        model.enable_input_require_grads()
    target = cfg["target"]
    if target in ("text-linear", None):
        n_layers = getattr(getattr(model.config, "text_config", model.config), "num_hidden_layers")
        top = cfg.get("top_layers")
        target = target_regex(TEXT_TARGETS, range(n_layers - top, n_layers) if top else None)
    if os.path.isdir(ckpt):
        model = PeftModel.from_pretrained(model, ckpt, is_trainable=True)
    else:
        model = get_peft_model(model, LoraConfig(r=cfg["rank"], lora_alpha=cfg["alpha"], lora_dropout=cfg["dropout"],
                                                 target_modules=target, task_type="CAUSAL_LM"))
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"trainable parameters {trainable}, load {time.time() - t_load:.1f}s", flush=True)

    misaligned = 0

    def encode(row):
        nonlocal misaligned
        msgs = row["messages"]
        prompt = tok.apply_chat_template(msgs[:-1], tokenize=False, add_generation_prompt=True, enable_thinking=False)
        full = tok.apply_chat_template(msgs, tokenize=False, enable_thinking=False)
        p_ids = tok(prompt, add_special_tokens=False)["input_ids"]
        f_ids = tok(full, add_special_tokens=False)["input_ids"]
        n = len(p_ids)
        if f_ids[:n] != p_ids:
            # The template renders the last assistant turn differently from the generation prompt (for example
            # an empty reasoning block): train only on what follows the longest shared prefix.
            misaligned += 1
            n = next((i for i, (a, b) in enumerate(zip(f_ids, p_ids)) if a != b), min(len(f_ids), len(p_ids)))
        ids = f_ids[: cfg["seq"]]
        labels = [-100] * min(n, len(ids)) + ids[n:]
        return ids, labels[: len(ids)]

    rows = [json.loads(line) for line in open(os.path.join(cfg["data_dir"], "train.jsonl")) if line.strip()]
    data = [encode(r) for r in rows]
    if misaligned:
        print(f"warning: {misaligned} of {len(rows)} examples: prompt and full rendering differ", flush=True)
    order = []
    for e in range(cfg["epochs"]):
        idx = list(range(len(data)))
        random.Random(cfg["seed"] + e).shuffle(idx)
        order += idx
    per_step = cfg["batch"] * cfg["accum"]
    total = math.ceil(len(order) / per_step)
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(params, lr=cfg["lr"], weight_decay=0.0)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 10) * max(0.0, 1 - s / max(1, total)))
    state_path = os.path.join(ckpt, "trainer_state.pt")
    if prog["step"] and os.path.exists(state_path):
        st = torch.load(state_path, map_location="cuda:0", weights_only=True)
        opt.load_state_dict(st["opt"])
        sched.load_state_dict(st["sched"])
    else:
        for _ in range(prog["step"]):
            sched.step()
    model.train()
    stats_path = os.path.join(out, "stats.json")
    stats = json.load(open(stats_path)) if os.path.exists(stats_path) else {"runs": []}
    run = {"start_step": prog["step"], "tokens": 0, "seconds": 0.0, "load_seconds": round(time.time() - t_load, 1)}
    stats["runs"].append(run)
    torch.cuda.reset_peak_memory_stats()

    def save(step):
        tmp = ckpt + ".tmp"
        shutil.rmtree(tmp, ignore_errors=True)
        model.save_pretrained(tmp)
        torch.save({"opt": opt.state_dict(), "sched": sched.state_dict()}, os.path.join(tmp, "trainer_state.pt"))
        shutil.rmtree(ckpt, ignore_errors=True)
        os.replace(tmp, ckpt)
        with open(prog_path + ".tmp", "w") as f:
            json.dump({"step": step, "total": total}, f)
        os.replace(prog_path + ".tmp", prog_path)
        write_stats()

    def write_stats():
        run["peak_gpu_gb"] = round(torch.cuda.max_memory_allocated() / 2**30, 2)
        run["peak_gpu_reserved_gb"] = round(torch.cuda.max_memory_reserved() / 2**30, 2)
        run["tokens_per_second"] = round(run["tokens"] / max(run["seconds"], 1e-9), 1)
        stats.update(trainable_parameters=trainable, examples=len(rows), steps=total, misaligned=misaligned)
        with open(stats_path + ".tmp", "w") as f:
            json.dump(stats, f, indent=1)
        os.replace(stats_path + ".tmp", stats_path)

    pad = tok.pad_token_id if tok.pad_token_id is not None else 0
    inner = model.get_base_model() if hasattr(model, "get_base_model") else model
    from torch.utils.checkpoint import checkpoint

    def chunk_loss(h, y):
        return torch.nn.functional.cross_entropy(inner.lm_head(h).float(), y, reduction="sum")

    def lm_loss(ids, att, lab):
        """Mean next-token loss over the labelled (assistant) positions. The vocabulary is large (248k for
        the base model), so full logits for batch 4 x 2048 tokens would take 8 GB in float32 and ran out of memory on a
        24 GB card next to the app's model server: the output layer runs only on labelled positions, in chunks
        recomputed during the backward pass."""
        hidden = inner.model(input_ids=ids, attention_mask=att).last_hidden_state
        keep = lab[:, 1:] != -100
        h, y = hidden[:, :-1][keep], lab[:, 1:][keep]
        total = hidden.new_zeros((), dtype=torch.float32)
        for i in range(0, h.shape[0], 1024):
            total = total + checkpoint(chunk_loss, h[i:i + 1024], y[i:i + 1024], use_reentrant=False)
        return total / max(1, y.numel())
    for step in range(prog["step"], total):
        t0 = time.time()
        chunk = order[step * per_step:(step + 1) * per_step]
        tokens = sum(len(data[i][0]) for i in chunk)
        loss_sum = 0.0
        for b in range(0, len(chunk), cfg["batch"]):
            batch = [data[i] for i in chunk[b:b + cfg["batch"]]]
            n = max(len(x[0]) for x in batch)
            ids = torch.tensor([x[0] + [pad] * (n - len(x[0])) for x in batch], device="cuda:0")
            lab = torch.tensor([x[1] + [-100] * (n - len(x[1])) for x in batch], device="cuda:0")
            att = torch.tensor([[1] * len(x[0]) + [0] * (n - len(x[0])) for x in batch], device="cuda:0")
            loss = lm_loss(ids, att, lab) / cfg["accum"]
            loss.backward()
            loss_sum += loss.item()
        opt.step()
        sched.step()
        opt.zero_grad(set_to_none=True)
        torch.cuda.synchronize()
        run["seconds"] += time.time() - t0
        run["tokens"] += tokens
        print(f"step {step + 1}/{total} loss {loss_sum:.4f} {tokens / (time.time() - t0):.0f} tok/s", flush=True)
        if os.getppid() != parent:
            stop["now"] = True
        if (step + 1) % cfg["save_every"] == 0 or stop["now"]:
            save(step + 1)
        if stop["now"]:
            return 3
    write_stats()
    final = os.path.join(out, "final")
    tmp = final + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    model.save_pretrained(tmp)
    os.replace(tmp, final)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
