"""User settings with defaults. Only the keys in USER_KEYS can be changed from the app or the CLI
(`learn set`); the rest are for whoever installs or develops the engine. `share_with_hive` is fixed to
false. Learning itself (practice, training, the gate, the verified-solution library) never sends anything off
the machine. Two separate, optional features can, each behind its own switch that is off until the user turns
it on: shared learning with trusted devices (SHARED-LEARNING.md, share.py) and contributing verified practice
exercises to the project (CONTRIBUTION.md, contribute.py: statements, tests, verified solutions and attempt
results, never chats, files, the library or held-out exercises)."""
import copy
import os
import shutil

from .jsonio import atomic_write_json, read_json

DEFAULTS = {
    "enabled": False,  # the app asks the user once (see APP-INTEGRATION.md) before turning it on
    "paused": False,
    "use_my_code_runs": True,  # opt-out: practice seeded by the user's own Code-mode runs
    "share_with_hive": False,  # future; always false in this version
    "max_minutes_per_day": 180,
    "max_disk_mb": 6144,
    "keep_generations": 5,
    "idle_minutes": 10,  # no keyboard/mouse input and no chat message for this long
    "max_load_per_cpu": 0.6,  # 1-minute load average per core above which it waits
    "practice": {
        "tasks_per_generation": 120,
        "n_solve": 5,  # independent attempts per exercise (cloud loop: 5)
        "n_verify": 2,  # independent test suites per exercise (cloud loop: 2)
        "min_asserts": 6,  # a suite with fewer asserts is not considered (cloud loop: 6)
        "mutation_threshold": 0.7,  # a trusted suite rejects at least this share of mutants (cloud loop: 0.7)
        "require_suite_agreement": True,  # stricter than the cloud loop: every valid suite must pass the majority
        "heldout_percent": 10,  # verified exercises kept out of training to measure the practice area
        "max_user_seeds": 60,
        "user_seed_days": 90,
    },
    "train": {
        "backend": "auto",  # auto | mlx | torch | mock
        "preset": "auto",
        "replay_ratio": 1.0,  # replay rows per own row (round 3: narrow practice alone hurt general skills)
        "min_examples": 60,
        "epochs": 1,
        "python": None,  # interpreter with the backend's packages (default: the one running the engine)
        "use_pool": True,  # train on this generation's rows plus the verified pool (memory/verified.jsonl, pool.py)
        "pool_cap": 5000,  # rows kept in the verified pool (newest kept)
    },
    "gate": {
        "alpha_better": 0.05,  # on the target area; without a target, family-wise split over the areas (Bonferroni)
        "alpha_worse": 0.20,  # per area, one-sided, no correction: quick to call a regression (see gate.py)
        "max_drop": 0.05,  # an area whose mean drops more than this is worse whatever the test says
        "own_heldout_counts": False,  # if true, a gain on the held-out own practice can be the "better" area
        "curtail": True,  # stop the candidate's evaluation once it is rejected whatever the remaining answers (exact)
        # "better" only on the area the generation practised (coding for code practice), at alpha_better with no
        # Bonferroni split; the other areas are regression checks only. False: better on any area, Bonferroni.
        "target_area": True,
    },
    "sandbox": {"min_level": "os", "timeout_sec": 10, "memory_mb": 1024},
    "model": {"base_url": "http://127.0.0.1:8791/v1", "name": "core", "request_timeout": 600,
              "est_tokens_per_sec": 12,  # for estimates only; Core-1-mini Q4_K_M measured 8-15 tok/s on an 8 GB Mac
              # Independent practice samples requested at once (llama-server's default is 4 slots). 1 = one by one.
              "parallel": 4},
    "serve_with": "llama",  # llama (llama-server + GGUF LoRA) or mlx (mlx_lm.server --adapter-path); see DESIGN.md
    "runtime_tag": None,  # the app sets it to the llama.cpp build; a change invalidates cached gate results
    # Commands the engine runs to hand the machine over (see APP-INTEGRATION.md). argv lists, or null.
    "hooks": {
        "stop_serving": None,
        "start_serving": None,
        # Starts a private server for evaluation. Placeholders: {model} {adapter} {port} {adapter_args}
        "eval_server": None,
        "eval_port": None,  # None: a free port each time (8793 is the hive daemon's peer port)
        "ready_timeout": 180,  # seconds to wait for the app's server to come back before using it
    },
    # Where the model files are. Filled by the app when it installs a model with a learning pack.
    "model_files": {"gguf": None, "mlx_dir": None, "hf_dir": None, "hf_config_dir": None, "size_b": None},
    "convert": {"llama_cpp_dir": None, "python": None},
}

USER_KEYS = {
    "use_my_code_runs": bool,
    "max_minutes_per_day": int,
    "max_disk_mb": int,
    "keep_generations": int,
    "idle_minutes": int,
}
LIMITS = {"max_minutes_per_day": (0, 24 * 60), "max_disk_mb": (512, 1 << 20), "keep_generations": (1, 50), "idle_minutes": (1, 24 * 60)}


def _merge(base, over):
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def load(paths):
    s = _merge(DEFAULTS, read_json(paths.settings, {}) or {})
    s["share_with_hive"] = False
    if s["train"]["backend"] != "mock":
        _app_defaults(paths, s)
    return s


def _app_defaults(paths, s):
    """Hooks and model files for the OpenCores app this engine ships in (bin/opencores next to learn/),
    unless settings.json sets them. The hooks hand the model server over (APP-INTEGRATION.md)."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cli = os.path.join(root, "bin", "opencores")
    hooks = s["hooks"]
    if os.path.isfile(cli):
        for key, verb in (("stop_serving", "stop"), ("start_serving", "start"), ("reload_serving", "reload")):
            if not hooks.get(key):
                hooks[key] = [cli, "model", verb]
    cfg = read_json(paths.app_config, {}) or {}
    files = s["model_files"]
    if not files.get("gguf") and cfg.get("modelPath"):
        files["gguf"] = cfg["modelPath"]
    if not files.get("hf_dir") and files.get("gguf"):
        # The merged safetensors model the torch backend trains on: a folder named after the model
        # (Core-1-mini-Q4_K_M.gguf -> Core-1-mini/) next to the GGUF or in $OPENCORES_HOME/models.
        from .admin import model_name
        name = model_name(files["gguf"])
        for d in (os.path.join(os.path.dirname(files["gguf"]), name or ""), os.path.join(paths.home, "models", name or "")):
            if name and os.path.isfile(os.path.join(d, "config.json")) and any(
                    f.endswith(".safetensors") for f in os.listdir(d)):
                files["hf_dir"] = d
                break
    build = read_json(os.path.join(paths.home, "bin", "llama-build.json"), {}) or {}
    if not s.get("runtime_tag") and build.get("tag"):
        s["runtime_tag"] = f"llama.cpp {build['tag']} {build.get('variant', '')}".strip()
    if not hooks.get("eval_server"):
        llama = shutil.which("llama-server") or os.path.join(paths.home, "bin", "llama-server")
        if os.path.isfile(llama):
            hooks["eval_server"] = [llama, "-m", "{model}", "--host", "127.0.0.1", "--port", "{port}", "--jinja",
                                    "-c", "4096", "--alias", s["model"]["name"], "{adapter_args}"]


def save(paths, settings):
    stored = read_json(paths.settings, {}) or {}
    stored.update({k: settings[k] for k in settings if k in DEFAULTS})
    stored["share_with_hive"] = False
    os.makedirs(paths.root, exist_ok=True)
    atomic_write_json(paths.settings, stored)


def set_value(paths, key, raw):
    """Changes one user setting. Raises ValueError on an unknown key or a bad value."""
    if key == "share_with_hive":
        raise ValueError("share_with_hive is not available in this version")
    if key not in USER_KEYS:
        raise ValueError(f"unknown or protected setting: {key}")
    typ = USER_KEYS[key]
    if typ is bool:
        if str(raw).lower() in ("1", "true", "on", "yes"):
            val = True
        elif str(raw).lower() in ("0", "false", "off", "no"):
            val = False
        else:
            raise ValueError(f"{key} must be on or off")
    else:
        try:
            val = typ(raw)
        except (TypeError, ValueError):
            raise ValueError(f"{key} must be a number")
        lo, hi = LIMITS[key]
        if not lo <= val <= hi:
            raise ValueError(f"{key} must be between {lo} and {hi}")
    stored = read_json(paths.settings, {}) or {}
    stored[key] = val
    os.makedirs(paths.root, exist_ok=True)
    atomic_write_json(paths.settings, stored)
    return val


def set_flag(paths, key, value):
    if key not in ("enabled", "paused"):
        raise ValueError(key)
    stored = read_json(paths.settings, {}) or {}
    stored[key] = bool(value)
    os.makedirs(paths.root, exist_ok=True)
    atomic_write_json(paths.settings, stored)
