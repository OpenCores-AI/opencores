"""When the engine may work: switched on, not paused, not in low power mode, on mains power, the machine idle,
within the daily minutes and the disk budget.

Power and low power follow the app (lib/server/power.ts and scripts/lowpower.mjs):
  - low power mode is `lowPower: true` in $OPENCORES_HOME/config.json;
  - battery: macOS `pmset -g batt` ("'Battery Power'" means on battery), Linux /sys/class/power_supply/BAT*;
    OPENCORES_BATTERY="80,ac" or "25,battery" overrides, as in the app (tests and odd machines);
    OPENCORES_LEARN_BATTERY does the same for the engine only.
  - A machine without a battery counts as on mains power.
Idle:
  - no keyboard or mouse input for idle_minutes (macOS: HIDIdleTime from `ioreg -c IOHIDSystem`; Linux:
    `xprintidle` when present, else unknown and only the next rule applies),
  - and no chat message in the app for idle_minutes (newest messages.created_at, read-only),
  - and the 1-minute load average per core under max_load_per_cpu (other heavy work is running otherwise).
  OPENCORES_LEARN_IDLE_SECONDS overrides the input idle time (tests).
Nothing here changes any setting of the machine."""
import datetime
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import time

from .jsonio import atomic_write_json, read_json


def low_power(paths):
    cfg = read_json(paths.app_config, {}) or {}
    return cfg.get("lowPower") is True


def battery():
    """{"percent": int, "on_battery": bool} or None when there is no battery or it cannot be read."""
    forced = os.environ.get("OPENCORES_LEARN_BATTERY") or os.environ.get("OPENCORES_BATTERY")
    if forced:
        pct, _, source = forced.partition(",")
        try:
            return {"percent": int(float(pct)), "on_battery": source.strip() == "battery"}
        except ValueError:
            return None
    try:
        if sys.platform == "darwin":
            out = subprocess.run(["pmset", "-g", "batt"], capture_output=True, text=True, timeout=3).stdout
            m = re.search(r"(\d{1,3})%", out)
            if m:
                return {"percent": int(m.group(1)), "on_battery": "'Battery Power'" in out}
        elif sys.platform.startswith("linux"):
            base = "/sys/class/power_supply"
            for name in sorted(os.listdir(base)):
                if name.upper().startswith("BAT"):
                    with open(os.path.join(base, name, "capacity")) as f:
                        pct = int(f.read().strip())
                    with open(os.path.join(base, name, "status")) as f:
                        status = f.read().strip()
                    return {"percent": pct, "on_battery": status == "Discharging"}
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    return None


def input_idle_seconds():
    forced = os.environ.get("OPENCORES_LEARN_IDLE_SECONDS")
    if forced:
        try:
            return float(forced)
        except ValueError:
            return None
    try:
        if sys.platform == "darwin":
            out = subprocess.run(["ioreg", "-c", "IOHIDSystem", "-d", "4"], capture_output=True, text=True, timeout=3).stdout
            m = re.search(r'"HIDIdleTime"\s*=\s*(\d+)', out)
            if m:
                return int(m.group(1)) / 1e9
        elif shutil.which("xprintidle"):
            out = subprocess.run(["xprintidle"], capture_output=True, text=True, timeout=3).stdout.strip()
            return int(out) / 1000.0
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    return None


def last_chat_activity(db_path):
    """Seconds since the newest chat message, or None (no database). Read-only."""
    if not db_path or not os.path.exists(db_path):
        return None
    try:
        con = sqlite3.connect("file:" + os.path.abspath(db_path) + "?mode=ro", uri=True, timeout=3)
        try:
            con.execute("PRAGMA query_only = 1")
            row = con.execute("SELECT MAX(created_at) FROM messages").fetchone()
        finally:
            con.close()
    except sqlite3.Error:
        return None
    if not row or row[0] is None:
        return None
    return max(0.0, time.time() - row[0] / 1000.0)


def load_per_cpu():
    try:
        return os.getloadavg()[0] / max(1, os.cpu_count() or 1)
    except OSError:
        return None


def free_disk_mb(path):
    p = path
    while not os.path.exists(p):
        p = os.path.dirname(p)
    return shutil.disk_usage(p).free // (1 << 20)


# ---------------------------------------------------------------- daily budget

class Usage:
    def __init__(self, paths):
        self.paths = paths

    @staticmethod
    def today():
        return datetime.date.today().isoformat()

    def minutes_today(self):
        data = read_json(self.paths.usage, {}) or {}
        return data.get(self.today(), 0) / 60.0

    def add_seconds(self, seconds):
        if seconds <= 0:
            return
        data = read_json(self.paths.usage, {}) or {}
        day = self.today()
        data[day] = data.get(day, 0) + seconds
        keep = sorted(data)[-31:]  # a month is enough for the UI
        os.makedirs(self.paths.root, exist_ok=True)
        atomic_write_json(self.paths.usage, {k: data[k] for k in keep})


def check(paths, settings, registry_bytes=None, ignore_idle=False):
    """Returns {ok, reasons: [...], facts: {...}}. reasons are short machine-readable codes with text."""
    reasons = []
    facts = {}
    if not settings.get("enabled"):
        reasons.append(("off", "learning is switched off"))
    if settings.get("paused"):
        reasons.append(("paused", "learning is paused"))
    facts["low_power"] = low_power(paths)
    if facts["low_power"]:
        reasons.append(("low_power", "low power mode is on"))
    b = battery()
    facts["battery"] = b
    if b and b["on_battery"]:
        reasons.append(("on_battery", "running on battery"))
    idle_needed = settings["idle_minutes"] * 60
    facts["input_idle_seconds"] = input_idle_seconds()
    facts["chat_idle_seconds"] = last_chat_activity(paths.app_db)
    facts["load_per_cpu"] = load_per_cpu()
    if not ignore_idle:
        if facts["input_idle_seconds"] is not None and facts["input_idle_seconds"] < idle_needed:
            reasons.append(("busy_input", "the computer is in use"))
        if facts["chat_idle_seconds"] is not None and facts["chat_idle_seconds"] < idle_needed:
            reasons.append(("busy_chat", "the app was used recently"))
        if facts["load_per_cpu"] is not None and facts["load_per_cpu"] > settings["max_load_per_cpu"]:
            reasons.append(("busy_load", "other programs are using the processor"))
    used = Usage(paths).minutes_today()
    facts["minutes_today"] = round(used, 1)
    facts["minutes_left_today"] = max(0.0, settings["max_minutes_per_day"] - used)
    if facts["minutes_left_today"] <= 0.5:
        reasons.append(("budget", "today's learning time is used up"))
    if registry_bytes is not None:
        facts["disk_used_mb"] = registry_bytes // (1 << 20)
        if facts["disk_used_mb"] >= settings["max_disk_mb"]:
            reasons.append(("disk", "the disk space allowed for learning is used up"))
    facts["disk_free_mb"] = free_disk_mb(paths.root)
    if facts["disk_free_mb"] < 2048:
        reasons.append(("disk_free", "less than 2 GB free on the disk"))
    return {"ok": not reasons, "reasons": [{"code": c, "text": t} for c, t in reasons], "facts": facts}
