"""Housekeeping commands used by the app: backend setup, learning packs, forgetting everything.

Learning packs live in the repository under learn/pack/<model>/ (for example learn/pack/Core-1-mini/), one
per model, named after the model file without its quantisation suffix (Core-1-mini-Q4_K_M.gguf ->
Core-1-mini). `pack auto` installs the one matching the app's model into the state folder. learn/pack/placeholder/
is a synthetic pack for tests and UI development: the engine refuses to judge a real model with it."""
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time

from .jsonio import atomic_write_json, read_json, sha256_file
from .paths import ENGINE_DIR
from .suite import FORMAT, Pack, PackError, install, validate_items

PACKS_DIR = os.path.join(ENGINE_DIR, "pack")
_QUANT = re.compile(r"[-.](?:I?Q\d[\w]*|F16|BF16|F32|MLX[\w-]*|\d+bit)$", re.I)


def model_name(model_path):
    """Core-1-mini-Q4_K_M.gguf -> Core-1-mini. None for an empty path."""
    if not model_path:
        return None
    name = os.path.basename(str(model_path).rstrip("/"))
    name = re.sub(r"\.gguf$", "", name, flags=re.I)
    prev = None
    while prev != name:
        prev, name = name, _QUANT.sub("", name)
    return name or None


def app_model(paths):
    cfg = read_json(paths.app_config, {}) or {}
    path = cfg.get("modelPath") or ""
    return {"file": os.path.basename(path) if path else None, "name": model_name(path)}


# ---------------------------------------------------------------- packs

def pack_auto(paths, model=None):
    """Installs learn/pack/<model>/ when it exists and differs from the installed one. Removes an installed
    pack that belongs to another model (or a placeholder), so the app can say plainly that it is missing."""
    name = model_name(model) if model else app_model(paths)["name"]
    installed = read_json(os.path.join(paths.pack, "manifest.json"))
    src = os.path.join(PACKS_DIR, name) if name else None
    if src and os.path.isfile(os.path.join(src, "manifest.json")):
        same = installed and sha256_file(os.path.join(src, "manifest.json")) == sha256_file(os.path.join(paths.pack, "manifest.json"))
        if same:
            return {"installed": True, "model": name, "changed": False}
        info = install(src, paths.pack)
        return {"installed": True, "model": name, "changed": True, **info}
    if not name:  # no model file configured (an external server): leave whatever is installed
        return {"installed": bool(installed), "model": installed.get("model") if installed else None,
                "placeholder": bool(installed and installed.get("placeholder"))}
    if installed:
        remove_pack(paths)  # a pack for another model, or a placeholder, must not judge this one
    return {"installed": False, "model": name, "reason": "no learning pack for this model"}


def remove_pack(paths):
    if os.path.exists(paths.pack):
        for root, dirs, files in os.walk(paths.pack):
            os.chmod(root, 0o700)
            for f in files:
                os.chmod(os.path.join(root, f), 0o600)
        shutil.rmtree(paths.pack)


def pack_build(model, size_b, suite, health, replay, out, hf_config=None, areas=None, min_per_area=40, health_min_pass=None,
               provisional=False, generated=None, heldback=None):
    """Assembles and validates a pack from its files. Raises PackError with every problem found.
    generated: the manifest's "generated" section (dict, see suite.py) or None. heldback: a held-back items file."""
    from .generators import areas_of, validate_config
    suite_rows = _read_rows(suite, "suite")
    health_rows = _read_rows(health, "health")
    held_rows = _read_rows(heldback, "heldback") if heldback else []
    gen_areas = areas_of(generated) if generated else {}
    areas = list(areas or sorted({r.get("area") for r in suite_rows if isinstance(r, dict)} | set(gen_areas)))
    problems = validate_config(generated) if generated is not None else []
    p, per_area = validate_items(suite_rows, areas, min_per_area, {a: c.get("items", 0) for a, c in gen_areas.items()})
    problems += p
    hb, _ = validate_items(held_rows, areas)
    problems += ["heldback: " + x for x in hb]
    shared = {r.get("id") for r in held_rows} & ({r.get("id") for r in suite_rows} | {r.get("id") for r in health_rows})
    if shared:
        problems.append(f"heldback shares ids with the suite or the health set: {sorted(shared)[:5]}")
    hp, _ = validate_items(health_rows)
    problems += ["health: " + p for p in hp]
    ids = {r.get("id") for r in suite_rows} & {r.get("id") for r in health_rows}
    if ids:
        problems.append(f"health and suite share ids: {sorted(ids)[:5]}")
    if problems:
        raise PackError("; ".join(problems[:20]))
    tmp = out + ".tmp"
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    manifest = {"format": FORMAT, "model": model, "size_b": size_b}
    if provisional:
        manifest["provisional"] = True
        manifest["note"] = ("PROVISIONAL pack for the first real runs; items written for testing the machinery, "
                            "to be replaced by the final curated pack")
    for key, src in (("suite", suite), ("health", health), ("replay", replay), ("heldback", heldback)):
        if src:
            shutil.copy2(src, os.path.join(tmp, f"{key}.jsonl"))
            manifest[key] = {"file": f"{key}.jsonl", "sha256": sha256_file(os.path.join(tmp, f"{key}.jsonl"))}
    manifest["suite"].update(areas=areas, min_items_per_area=min_per_area)
    if "health" in manifest:
        manifest["health"]["min_pass"] = health_min_pass if health_min_pass is not None else max(1, len(health_rows) - 1)
    if generated:
        manifest["generated"] = generated
    if hf_config:
        shutil.copytree(hf_config, os.path.join(tmp, "hf-config"))
        manifest["hf_config_dir"] = "hf-config"
    atomic_write_json(os.path.join(tmp, "manifest.json"), manifest, mode=0o644)
    info = Pack(tmp).verify()
    if os.path.exists(out):
        shutil.rmtree(out)
    os.replace(tmp, out)
    return {"out": out, **info, "per_area": per_area}


def _read_rows(path, what):
    if not path:
        return []
    rows = []
    with open(path, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            if line.strip():
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError as e:
                    raise PackError(f"{what} line {n}: not JSON ({e.msg})")
    return rows


# ---------------------------------------------------------------- backend setup

SIZES = {  # shown before setup starts; torch measured on Ubuntu 24.04 + L4 (REAL-RUN-linux.md), mlx an estimate
    "mlx": {"download_gb": 0.6, "minutes": "5 to 15", "requirements": "requirements-mlx.txt"},
    "torch": {"download_gb": 3.0, "minutes": "5 to 30", "requirements": "requirements-torch.txt"},
}
PIP_PYZ = "https://bootstrap.pypa.io/pip/pip.pyz"
LLAMA_SRC = "https://github.com/ggml-org/llama.cpp/archive/refs/tags/{tag}.tar.gz"


def setup_plan(paths, settings, backend):
    venv = paths.p("venv")
    py = os.path.join(venv, "bin", "python")
    base = settings["train"].get("base_python") or sys.executable
    if backend not in SIZES:
        return {"backend": backend, "commands": [], "python": None}
    req = os.path.join(ENGINE_DIR, SIZES[backend]["requirements"])
    pip = [py, "-m", "pip", "--disable-pip-version-check", "--no-input"]
    inst = ["install", "--progress-bar", "off"]
    return {"backend": backend, "venv": venv, "python": py, **SIZES[backend],
            "note": "download size and time depend on the network; torch measured once on Ubuntu 24.04",
            "commands": [[base, "-m", "venv", venv], pip + inst + ["--upgrade", "pip"], pip + inst + ["-r", req]]}


def _alive(pid):
    try:
        os.kill(int(pid), 0)
        return True
    except (ProcessLookupError, ValueError, TypeError):
        return False
    except PermissionError:
        return True


def setup_state(paths, settings, backend):
    st = read_json(paths.p("setup.json")) or {}
    if backend == "mock":
        return {"ready": True, "backend": "mock", "state": "done"}
    if backend is None:
        return {"ready": False, "backend": None, "state": "unsupported",
                "reason": "training needs Apple Silicon (MLX) or an NVIDIA GPU (PyTorch)"}
    if st.get("state") == "running" and not _alive(st.get("pid")):
        from .jsonio import FileLock
        # The setup process was killed (logout, power cut). Its pip child inherits the lock, so while an orphaned
        # pip still runs this stays "running"; afterwards `setup` starts again where it was.
        if not FileLock(paths.p("setup.lock")).holder():
            st["state"] = "interrupted"
    py = settings["train"].get("python")
    ready = bool(py and os.path.exists(py) and st.get("state") == "done" and st.get("backend") == backend)
    return {"ready": ready, "backend": backend, **{k: v for k, v in st.items() if k not in ("backend", "pid")},
            **{k: SIZES[backend][k] for k in ("download_gb", "minutes")}}


def _du_mb(path):
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.lstat(os.path.join(root, f)).st_size
            except OSError:
                pass
    return total // (1 << 20)


def llama_build_tag(paths, settings):
    """The llama.cpp build tag (bNNNN) of the app's llama-server: from the installer's llama-build.json, else
    from `llama-server --version`. None when unknown."""
    info = read_json(os.path.join(paths.home, "bin", "llama-build.json")) or {}
    if re.fullmatch(r"b\d+", str(info.get("tag") or "")):
        return info["tag"]
    tmpl = (settings.get("hooks") or {}).get("eval_server") or []
    exe = tmpl[0] if tmpl else shutil.which("llama-server")
    if not exe:
        return None
    try:
        env = dict(os.environ, LD_LIBRARY_PATH=os.path.dirname(exe))
        out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=30, env=env)
        return parse_build_tag(out.stdout + out.stderr)
    except (OSError, subprocess.SubprocessError):
        return None


def parse_build_tag(text):
    """bNNNN from `llama-server --version`. Builds print "version: 4589 (abc)" or, e.g. Homebrew's,
    "version: 1.0.0 (build 12359, commit b1b770d90)": the build number wins over a dotted version, which
    would otherwise give the nonexistent tag b1 (measured on an 8 GB Mac, 17 Nov 2026)."""
    m = re.search(r"build[: ]+(\d+)", text) or re.search(r"version: (\d+)(?![\d.])", text)
    return f"b{m.group(1)}" if m else None


def fetch_converter(paths, tag, log_path):
    """Downloads llama.cpp's source for exactly this build and keeps what convert_lora_to_gguf.py needs
    (top-level scripts, conversion/, gguf-py/, requirements/) in learn/llama.cpp-<tag>. Returns the folder."""
    import tarfile
    import urllib.request
    dest = paths.p(f"llama.cpp-{tag}")
    if os.path.isfile(os.path.join(dest, "convert_lora_to_gguf.py")):
        return dest
    tmp = dest + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    archive = os.path.join(tmp, "src.tar.gz")
    with open(log_path, "ab") as log:
        log.write(f"\n--- download {LLAMA_SRC.format(tag=tag)}\n".encode())
    with urllib.request.urlopen(LLAMA_SRC.format(tag=tag), timeout=120) as r, open(archive, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    keep_dirs = ("conversion/", "gguf-py/", "requirements/")
    with tarfile.open(archive) as t:
        members = []
        for m in t.getmembers():
            parts = m.name.split("/", 1)
            if len(parts) != 2 or not (m.isfile() or m.isdir()):
                continue
            rel = parts[1]
            if (("/" not in rel and rel.endswith(".py")) or rel.startswith(keep_dirs)) and ".." not in rel.split("/"):
                m.name = rel
                members.append(m)
        try:
            t.extractall(os.path.join(tmp, "src"), members=members, filter="data")
        except TypeError:  # Python without extraction filters; the names were checked above
            t.extractall(os.path.join(tmp, "src"), members=members)
    os.remove(archive)
    shutil.rmtree(dest, ignore_errors=True)
    os.replace(os.path.join(tmp, "src"), dest)
    shutil.rmtree(tmp, ignore_errors=True)
    return dest


def _bootstrap_pip(paths, base, py, log_path):
    """Ubuntu's python3 has no ensurepip unless the python3-venv package is installed (root), so `-m venv`
    leaves a virtual environment without pip. pip's own zipapp installs pip into it without root."""
    import urllib.request
    pyz = paths.p("pip.pyz")
    if not os.path.isfile(pyz):
        with urllib.request.urlopen(PIP_PYZ, timeout=120) as r, open(pyz + ".tmp", "wb") as f:
            shutil.copyfileobj(r, f)
        os.replace(pyz + ".tmp", pyz)
    with open(log_path, "ab") as out:
        return subprocess.run([base, pyz, "--python", py, "--disable-pip-version-check", "install", "pip"],
                              stdout=out, stderr=subprocess.STDOUT).returncode == 0


def setup(paths, settings, backend, dry_run=False, log=print):
    """Creates $OPENCORES_HOME/learn/venv and installs the backend's packages into it, then the llama.cpp
    converter that matches the app's llama-server (adapter -> GGUF). Progress goes to setup.json (state
    running/done/failed/interrupted, step, pid), which the app shows. Safe to run again after an interruption:
    finished steps are skipped (an existing venv is reused; pip keeps downloaded wheels in its cache)."""
    from .jsonio import Busy, FileLock
    plan = setup_plan(paths, settings, backend)
    if dry_run or backend == "mock" or not plan["commands"]:
        return {"dry_run": dry_run, **plan, "ready": backend == "mock"}
    status_path = paths.p("setup.json")
    log_path = paths.p("setup.log")
    os.makedirs(paths.root, exist_ok=True)
    lock = FileLock(paths.p("setup.lock"))
    try:
        lock.acquire()
    except Busy as e:
        return {"ready": False, "state": "running", "pid": e.args[0] if e.args else None}
    try:
        started = int(time.time())
        # pip's downloads go to a private cache: a run killed in the middle reuses the wheels it already has, and
        # the cache (about the size of the download) is deleted once everything is installed.
        pip_cache = paths.p("pip-cache")
        pip_env = dict(os.environ, PIP_CACHE_DIR=pip_cache)
        py = plan["python"]
        base = plan["commands"][0][0]
        steps = plan["commands"]
        total = len(steps) + 1
        for i, cmd in enumerate(steps, 1):
            atomic_write_json(status_path, {"state": "running", "backend": backend, "step": i, "steps": total,
                                            "started_at": started, "pid": os.getpid()})
            if i == 1 and os.path.exists(py) and subprocess.run([py, "-c", "import sys"], capture_output=True).returncode == 0:
                pass  # the venv exists from an earlier, interrupted run
            else:
                with open(log_path, "ab") as out:
                    out.write(f"\n--- {time.strftime('%Y-%m-%d %H:%M:%S')} {' '.join(cmd)}\n".encode())
                    out.flush()
                    p = subprocess.run(cmd, stdout=out, stderr=subprocess.STDOUT, pass_fds=(lock.fd,), env=pip_env)
                ok = p.returncode == 0
                if i == 1 and os.path.exists(py):
                    ok = True  # a venv without pip (no ensurepip) is completed below
                if not ok:
                    atomic_write_json(status_path, {"state": "failed", "backend": backend, "step": i, "started_at": started,
                                                    "error": f"{' '.join(cmd[:4])} failed; see setup.log"})
                    return {"ready": False, "state": "failed", "log": log_path}
            if i == 1 and subprocess.run([py, "-m", "pip", "--version"], capture_output=True).returncode != 0:
                try:
                    ok = _bootstrap_pip(paths, base, py, log_path)
                except OSError as e:
                    ok = False
                    with open(log_path, "ab") as out:
                        out.write(f"pip bootstrap failed: {e}\n".encode())
                if not ok:
                    atomic_write_json(status_path, {"state": "failed", "backend": backend, "step": i, "started_at": started,
                                                    "error": "the virtual environment has no pip and pip could not be installed; see setup.log"})
                    return {"ready": False, "state": "failed", "log": log_path}
        stored = read_json(paths.settings, {}) or {}
        stored.setdefault("train", {})["python"] = py
        conv = {}
        if (settings.get("convert") or {}).get("auto", True) and not (settings.get("convert") or {}).get("llama_cpp_dir"):
            atomic_write_json(status_path, {"state": "running", "backend": backend, "step": total, "steps": total,
                                            "started_at": started, "pid": os.getpid()})
            tag = llama_build_tag(paths, settings)
            if tag:
                try:
                    src = fetch_converter(paths, tag, log_path)
                    with open(log_path, "ab") as out:
                        p = subprocess.run(plan["commands"][1][:8] + [os.path.join(src, "gguf-py")],
                                           stdout=out, stderr=subprocess.STDOUT, pass_fds=(lock.fd,), env=pip_env)
                    if p.returncode == 0:
                        conv = {"llama_cpp_dir": src, "python": py, "tag": tag}
                except (OSError, ValueError) as e:
                    with open(log_path, "ab") as out:
                        out.write(f"converter download failed: {e}\n".encode())
            if not conv:
                atomic_write_json(status_path, {"state": "failed", "backend": backend, "step": total, "started_at": started,
                                                "error": "the llama.cpp converter could not be installed; see setup.log"})
                return {"ready": False, "state": "failed", "log": log_path}
            stored.setdefault("convert", {}).update(conv)
        atomic_write_json(paths.settings, stored)
        shutil.rmtree(pip_cache, ignore_errors=True)
        atomic_write_json(status_path, {"state": "done", "backend": backend, "started_at": started,
                                        "finished_at": int(time.time()), "venv_mb": _du_mb(plan["venv"])})
        return {"ready": True, "state": "done", "python": py, "seconds": int(time.time()) - started,
                "venv_mb": _du_mb(plan["venv"]), **({"converter": conv} if conv else {})}
    finally:
        lock.release()


# ---------------------------------------------------------------- forget

KEEP = {"pack", "venv", "setup.json", "setup.log", "setup.lock", "pip.pyz", "pip-cache", "lock"}


def forget(paths, serving):
    """Deletes everything learned and recorded (adapters, history and its key, reports, cached results,
    carried-over practice, the generation in progress, usage, settings). Keeps the pack and the installed
    tools. The caller holds the lock. Gives the model back and makes the server load the shipped model."""
    active = read_json(paths.active) or {}
    serving.resume()
    removed = []
    if os.path.isdir(paths.root):
        for name in sorted(os.listdir(paths.root)):
            if name in KEEP or name.startswith("llama.cpp-"):
                continue
            p = os.path.join(paths.root, name)
            if os.path.isdir(p):
                shutil.rmtree(p, ignore_errors=True)
            else:
                try:
                    os.remove(p)
                except FileNotFoundError:
                    pass
            removed.append(name)
    if active.get("generation"):
        try:
            serving.reload()
        except Exception:  # noqa: BLE001 - the server picks up the shipped model at its next start anyway
            pass
    return {"ok": True, "removed": removed, "was_active": active.get("generation")}


def stop_running(lock_holder):
    pid = lock_holder
    if pid and pid > 0:
        try:
            os.kill(pid, signal.SIGTERM)
            return True
        except (ProcessLookupError, PermissionError):
            return False
    return False
