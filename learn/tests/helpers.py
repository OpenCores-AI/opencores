import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile

APP_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

from learn.paths import Paths  # noqa: E402
from learn.testing import make_mock_settings, make_pack  # noqa: E402
from learn.suite import install  # noqa: E402

# Schema of the app tables the engine reads, copied from ~/.opencores/opencores.db (lib/server/db.ts) on 2026-11-15.
APP_SCHEMA = """
CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, system_prompt TEXT NOT NULL DEFAULT '',
  builtin INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, pinned INTEGER NOT NULL DEFAULT 0);
CREATE TABLE chats (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, title TEXT NOT NULL,
  unread INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, pinned INTEGER NOT NULL DEFAULT 0,
  task_id TEXT, kind TEXT NOT NULL DEFAULT 'chat', system_prompt TEXT NOT NULL DEFAULT '');
CREATE TABLE messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, role TEXT NOT NULL,
  content TEXT NOT NULL, steps TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, meta TEXT NOT NULL DEFAULT '{}');
CREATE INDEX messages_chat ON messages(chat_id, created_at);
"""


def rmtree(path):
    """Removes a folder even when parts of it were made read-only (the installed pack)."""
    if not os.path.exists(path):
        return
    for root, dirs, files in os.walk(path):
        os.chmod(root, stat.S_IRWXU)
        for f in files:
            try:
                os.chmod(os.path.join(root, f), stat.S_IRUSR | stat.S_IWUSR)
            except OSError:
                pass
    shutil.rmtree(path, ignore_errors=True)


class TempHome:
    """A throwaway $OPENCORES_HOME with a learn state folder, a synthetic pack and mock settings."""

    def __init__(self, settings=None, per_area=12, min_items_per_area=10, pack=True, generated=None, heldback=0):
        self.dir = tempfile.mkdtemp(prefix="oc-learn-test-")
        self.home = os.path.join(self.dir, "oc")
        self.root = os.path.join(self.home, "learn")
        os.makedirs(self.root)
        self.paths = Paths(self.root)
        self.paths.home = self.home
        self.write_settings(settings if settings is not None else make_mock_settings())
        if pack:
            src = make_pack(os.path.join(self.dir, "pack-src"), per_area, min_items_per_area, generated=generated,
                            heldback=heldback)
            install(src, self.paths.pack)

    def write_settings(self, s):
        with open(self.paths.settings, "w") as f:
            json.dump(s, f)

    def env(self, **extra):
        env = dict(os.environ)
        env.update(OPENCORES_HOME=self.home, OPENCORES_BATTERY="100,ac", OPENCORES_LEARN_IDLE_SECONDS="999999",
                   OPENCORES_DB=os.path.join(self.home, "opencores.db"), PYTHONPATH=APP_DIR)
        env.pop("OPENCORES_LEARN_CRASH_AT", None)
        env.update(extra)
        return env

    def cli(self, *args, **env):
        p = subprocess.run([sys.executable, "-m", "learn", "--json", *args], cwd=APP_DIR, env=self.env(**env),
                           capture_output=True, text=True, timeout=600)
        try:
            out = json.loads(p.stdout.strip().splitlines()[-1]) if p.stdout.strip() else None
        except json.JSONDecodeError:
            out = None
        return p.returncode, out, p

    def cleanup(self):
        rmtree(self.dir)


class EnvPatch:
    """Sets environment variables for in-process tests and restores them."""

    def __init__(self, **values):
        self.values, self.old = values, {}

    def __enter__(self):
        for k, v in self.values.items():
            self.old[k] = os.environ.get(k)
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        return self

    def __exit__(self, *exc):
        for k, v in self.old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


def quiet_env(home):
    return EnvPatch(OPENCORES_HOME=home.home, OPENCORES_BATTERY="100,ac", OPENCORES_LEARN_IDLE_SECONDS="999999",
                    OPENCORES_DB=os.path.join(home.home, "opencores.db"), OPENCORES_LEARN_CRASH_AT=None)
