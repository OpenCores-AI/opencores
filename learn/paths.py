"""Where everything lives. The state directory is $OPENCORES_HOME/learn (default ~/.opencores/learn).

  settings.json        user choices (on/off, own code runs, limits); written by `learn on|off|set`
  state.json           the generation in progress: number, phase, counters
  lock                 held while an engine process works (released by the OS if it dies)
  handover.json        present while the engine has asked the app to stop serving the model
  usage.json           minutes used per day
  history.jsonl        append-only, hash-chained and HMAC-signed record of every decision
  secret.key           local HMAC key for the history (0600, never leaves the machine)
  active.json          the adapter the model server must load (read by the app's start command)
  pack/                the learning pack shipped with the model (gate suite, health set, replay set)
  adapters/gen-NNNN/   adopted generations (training-format and serving-format adapter)
  work/gen-NNNN/       the generation in progress (seeds, practice log, training data, checkpoints, evals)
  evals/               cached per-item gate results of adopted models
  memory/              what carries over between generations (tasks it failed, verified rows not yet used)
  reports/gen-NNNN.json  what a generation practised and how it was decided (for the Learning page)
"""
import os

ENGINE_DIR = os.path.dirname(os.path.abspath(__file__))


def opencores_home():
    return os.environ.get("OPENCORES_HOME") or os.path.join(os.path.expanduser("~"), ".opencores")


class Paths:
    def __init__(self, root=None):
        self.home = opencores_home()
        self.root = os.path.abspath(root or os.environ.get("OPENCORES_LEARN_HOME") or os.path.join(self.home, "learn"))

    def p(self, *parts):
        return os.path.join(self.root, *parts)

    @property
    def settings(self):
        return self.p("settings.json")

    @property
    def state(self):
        return self.p("state.json")

    @property
    def lock(self):
        return self.p("lock")

    @property
    def handover(self):
        return self.p("handover.json")

    @property
    def usage(self):
        return self.p("usage.json")

    @property
    def history(self):
        return self.p("history.jsonl")

    @property
    def secret(self):
        return self.p("secret.key")

    @property
    def active(self):
        return self.p("active.json")

    @property
    def pack(self):
        return self.p("pack")

    @property
    def adapters(self):
        return self.p("adapters")

    @property
    def evals(self):
        return self.p("evals")

    @property
    def memory(self):
        return self.p("memory")

    @property
    def reports(self):
        return self.p("reports")

    @property
    def log(self):
        return self.p("engine.log")

    def work(self, gen):
        return self.p("work", gen)

    def adapter_dir(self, gen):
        return self.p("adapters", gen)

    # Files of the app this engine reads (never writes).
    @property
    def app_config(self):
        return os.path.join(self.home, "config.json")

    @property
    def app_db(self):
        return os.environ.get("OPENCORES_DB") or os.path.join(self.home, "opencores.db")


def gen_name(n):
    return f"gen-{n:04d}"


def gen_number(name):
    try:
        return int(name.split("-", 1)[1])
    except (IndexError, ValueError, AttributeError):
        return None
