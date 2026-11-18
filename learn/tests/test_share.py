"""Shared learning, engine side (share.py): switches, the outbox manifest and what it must not contain, the
checks before anything is loaded (identity, hashes, GGUF LoRA structure), the local gate with the probe set,
adoption with provenance, rejection, revocation, and forgetting. The network side is tested in hive/test."""
import json
import math
import os
import shutil
import struct
import time
import unittest

from .helpers import TempHome, quiet_env
from .test_engine import RUNNER, BASE
from learn import share
from learn.engine import Engine
from learn.jsonio import atomic_write_json, read_json, read_jsonl, sha256_file
from learn.registry import Registry
from learn.suite import Pack, install
from learn.testing import AREAS, MockProvider, MockTrainer, fence, make_mock_settings, make_pack


# ---------------------------------------------------------------- synthetic GGUF files

def _s(text):
    b = text.encode()
    return struct.pack("<Q", len(b)) + b


def _kv(key, value):
    if isinstance(value, str):
        return _s(key) + struct.pack("<I", 8) + _s(value)
    if isinstance(value, float):
        return _s(key) + struct.pack("<If", 6, value)
    return _s(key) + struct.pack("<II", 4, value)


def write_gguf(path, kv, tensors, data=True, trailing=b""):
    """tensors: [(name, dims (ggml order), type, values or None)]. F16 (type 1) and F32 (type 0) only."""
    align = 32
    blobs, infos, off = [], b"", 0
    for name, dims, ttype, values in tensors:
        n = 1
        for d in dims:
            n *= d
        es = 2 if ttype == 1 else 4
        vals = values if values is not None else [0.01 * ((i % 7) - 3) for i in range(n)]
        blob = struct.pack("<%d%s" % (n, "e" if ttype == 1 else "f"), *vals)
        infos += _s(name) + struct.pack("<I", len(dims)) + b"".join(struct.pack("<Q", d) for d in dims) + struct.pack("<IQ", ttype, off)
        pad = (-(off + len(blob))) % align
        blobs.append(blob + b"\0" * pad)
        off += len(blob) + pad
    head = b"GGUF" + struct.pack("<IQQ", 3, len(tensors), len(kv)) + b"".join(_kv(k, v) for k, v in kv.items()) + infos
    head += b"\0" * ((-len(head)) % align)
    with open(path, "wb") as f:
        f.write(head)
        if data:
            for b in blobs:
                f.write(b)
        f.write(trailing)
    return path


BASE_TENSORS = [("token_embd.weight", [64, 100], 0), ("blk.0.attn_q.weight", [64, 64], 0), ("blk.0.ffn_up.weight", [64, 128], 0),
                ("blk.1.attn_q.weight", [64, 64], 0), ("output.weight", [64, 100], 0)]


def base_gguf(path):
    return write_gguf(path, {"general.architecture": "testarch", "general.type": "model"},
                      [(n, d, t, None) for n, d, t in BASE_TENSORS], data=False)


def lora_gguf(path, rank=4, targets=(("blk.0.attn_q.weight", 64, 64), ("blk.0.ffn_up.weight", 64, 128)), kv=None, extra=(),
              b_dims=None, values=None, trailing=b"", alpha=8.0):
    meta = {"general.architecture": "testarch", "general.type": "adapter", "adapter.type": "lora", "adapter.lora.alpha": alpha}
    meta.update(kv or {})
    tensors = []
    for name, n_in, n_out in targets:
        tensors.append((name + ".lora_a", [n_in, rank], 1, values))
        tensors.append((name + ".lora_b", b_dims or [rank, n_out], 1, None if values is None else values[: rank * n_out]))
    tensors += list(extra)
    return write_gguf(path, meta, tensors, trailing=trailing)


class Gguf(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(settings={}, pack=False)
        self.base_path = base_gguf(os.path.join(self.h.dir, "base.gguf"))
        hdr = share.read_gguf(self.base_path, max_header=1 << 24, max_kv=100, max_tensors=100)
        self.base = {"architecture": hdr["kv"]["general.architecture"],
                     "tensors": {t["name"]: t["dims"] for t in hdr["tensors"] if len(t["dims"]) == 2}}

    def tearDown(self):
        self.h.cleanup()

    def p(self, name):
        return os.path.join(self.h.dir, name)

    def bad(self, path, words):
        with self.assertRaises(share.ShareError) as ctx:
            share.validate_gguf_lora(path, self.base)
        self.assertIn(words, str(ctx.exception))

    def test_valid_adapter_is_described(self):
        s = share.validate_gguf_lora(lora_gguf(self.p("ok.gguf")), self.base)
        self.assertEqual((s["rank"], s["targets"], s["tensors"], s["layers"]), (4, 2, 4, 1))
        self.assertEqual(s["modules"], ["attn_q", "ffn_up"])

    def test_not_gguf_or_pickle_is_refused(self):
        with open(self.p("pickle.bin"), "wb") as f:
            f.write(b"\x80\x04\x95\x10\x00\x00\x00\x00\x00\x00\x00\x8c\x08builtins\x94")
        self.bad(self.p("pickle.bin"), "not a GGUF file")
        with open(self.p("st.safetensors"), "wb") as f:
            f.write(struct.pack("<Q", 2) + b"{}")
        self.bad(self.p("st.safetensors"), "not a GGUF file")

    def test_wrong_shapes_rank_and_targets_are_refused(self):
        self.bad(lora_gguf(self.p("shape.gguf"), b_dims=[4, 65]), "do not match the model weight")
        self.bad(lora_gguf(self.p("rank.gguf"), rank=80), "above the limit")
        self.bad(lora_gguf(self.p("embd.gguf"), targets=(("token_embd.weight", 64, 100),)), "does not adapt a block weight")
        self.bad(lora_gguf(self.p("out.gguf"), targets=(("output.weight", 64, 100),)), "does not adapt a block weight")
        self.bad(lora_gguf(self.p("missing.gguf"), targets=(("blk.7.attn_q.weight", 64, 64),)), "does not adapt a block weight")
        self.bad(lora_gguf(self.p("extra.gguf"), extra=[("blk.0.attn_q.weight.bias", [64], 0, None)]), "unexpected tensor")
        half = write_gguf(self.p("half.gguf"), {"general.architecture": "testarch", "general.type": "adapter", "adapter.type": "lora",
                                               "adapter.lora.alpha": 8.0}, [("blk.0.attn_q.weight.lora_a", [64, 4], 1, None)])
        self.bad(half, "pairs")

    def test_metadata_and_layout_are_checked(self):
        self.bad(lora_gguf(self.p("type.gguf"), kv={"general.type": "model"}), "not a LoRA adapter")
        self.bad(lora_gguf(self.p("arch.gguf"), kv={"general.architecture": "other"}), "adapter is for other")
        self.bad(lora_gguf(self.p("scale.gguf"), alpha=4000.0), "scale")
        self.bad(lora_gguf(self.p("trail.gguf"), trailing=b"\0" * 4096), "after the last tensor")
        path = lora_gguf(self.p("cut.gguf"))
        with open(path, "r+b") as f:
            f.truncate(os.path.getsize(path) - 100)
        self.bad(path, "outside the file")

    def test_nan_and_absurd_weights_are_refused(self):
        one = (("blk.0.attn_q.weight", 64, 64),)
        self.bad(lora_gguf(self.p("nan.gguf"), targets=one, values=[math.nan] * 256), "NaN")
        self.bad(lora_gguf(self.p("big.gguf"), targets=one, values=[60000.0] * 256), "weights larger")

    def test_oversize_file_is_refused_before_parsing(self):
        path = lora_gguf(self.p("ok.gguf"))
        with self.assertRaises(share.ShareError) as ctx:
            share.validate_gguf_lora(path, self.base, dict(share.LIMITS, max_bytes=100))
        self.assertIn("more than", str(ctx.exception))

    def test_base_info_reads_the_real_model_file(self):
        s = {"train": {"backend": "mlx"}, "model_files": {"gguf": self.base_path}}
        info = share.base_info(self.h.paths, s)
        self.assertEqual(info["sha256"], sha256_file(self.base_path))
        self.assertEqual(info["tensors"]["blk.0.ffn_up.weight"], [64, 128])
        self.assertEqual(share.validate_adapter(self.h.paths, "gguf-lora", lora_gguf(self.p("ok.gguf")), s)["rank"], 4)


# ---------------------------------------------------------------- engine side with the mock model

SKILLS_GOOD = {"coding": 0.97, "math": 0.6, "instruction": 0.6, "test_writing": 0.6}


def probe_pack(folder, per_area=24, probe_n=80):
    """A synthetic pack with a probe pool (manifest key "probe")."""
    make_pack(folder, per_area, 10)
    rows = []
    for i in range(probe_n):
        k = 1000 + i
        rows.append({"id": f"probe-{i:03d}", "area": "coding", "kind": "code_tests",
                     "prompt": f"Write a Python function tri_{i}(x) that returns x times {k}.", "tests": f"assert tri_{i}(2) == {2 * k}",
                     "max_tokens": 100, "mock_good": fence(f"def tri_{i}(x):\n    return x * {k}"),
                     "mock_bad": fence(f"def tri_{i}(x):\n    return x")})
    with open(os.path.join(folder, "probe.jsonl"), "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    m = read_json(os.path.join(folder, "manifest.json"))
    m["probe"] = {"file": "probe.jsonl", "sha256": sha256_file(os.path.join(folder, "probe.jsonl"))}
    atomic_write_json(os.path.join(folder, "manifest.json"), m)
    return folder


def _write(path, mode, data):
    with open(path, mode) as f:
        f.write(data)


class ShareCase(unittest.TestCase):
    pool = False

    def setUp(self):
        self.h = TempHome(settings={}, per_area=24, pack=not self.pool)
        if self.pool:
            install(probe_pack(os.path.join(self.h.dir, "pack-src")), self.h.paths.pack)
        self.env = quiet_env(self.h)
        self.env.__enter__()
        self.h.write_settings(make_mock_settings(BASE))
        self.paths = self.h.paths

    def tearDown(self):
        self.env.__exit__()
        self.h.cleanup()

    def engine(self, base=None, extra_items=()):
        pack = Pack(self.paths.pack)
        provider = MockProvider(pack.suite() + pack.health() + list(extra_items), base or BASE)
        return Engine(self.paths, provider=provider, trainer=MockTrainer(BASE), runner=RUNNER)

    def offer(self, skills=None, **kw):
        return share.mock_offer(self.paths, skills=skills or SKILLS_GOOD, **kw)

    def receive(self, eng=None):
        return share.receive_run(self.paths, ignore_idle=True, engine=eng or self.engine())

    def local_generation(self, from_user=0):
        """An adopted local generation installed directly (no practice), as the engine would."""
        reg = Registry(self.paths)
        cand = os.path.join(self.h.dir, "cand")
        os.makedirs(cand, exist_ok=True)
        with open(os.path.join(cand, "adapter.mock.json"), "w") as f:
            json.dump({"skills": SKILLS_GOOD, "healthy": True}, f)
        reg.install("gen-0001", cand, "adapter.mock.json", "mock", {"parent": None, "scores": {"coding": {"before": 0.5, "after": 0.97}}})
        reg.adopt("gen-0001", {"data": {"train": 120, "own_examples": 60, "replay_examples": 60, "valid": 6, "from_user": from_user,
                                        "train_sha256": "x" * 64}, "kinds": {"solve_own": 10}, "backend": "mock",
                               "preset": {"rank": 8, "layers": 8}, "scores": {}})
        return reg


class Switches(ShareCase):
    def test_everything_is_off_by_default(self):
        self.assertEqual(share.settings(self.paths), {"share": False, "receive": {"devices": False, "friends": False, "project": False}})
        self.assertFalse(share.receiving(self.paths))
        with self.assertRaises(ValueError):
            share.set_switch(self.paths, "everyone", True)

    def test_receiving_off_discards_what_arrived(self):
        share.set_switch(self.paths, "devices", True)
        self.offer()
        self.assertEqual(share.pending(self.paths), 1)
        share.set_switch(self.paths, "devices", False)
        self.assertEqual(share.inbox_entries(self.paths), [])
        res = share.receive_run(self.paths, ignore_idle=True)
        self.assertEqual(res["status"], "nothing")

    def test_share_off_empties_the_outbox(self):
        self.local_generation()
        share.set_switch(self.paths, "share", True)
        self.assertIsNotNone(share.export(self.paths)["offer"])
        share.set_switch(self.paths, "share", False)
        self.assertEqual(os.listdir(share.share_dir(self.paths, "outbox")), [])

    def test_command_word_detection(self):
        self.assertTrue(share.wants(["--json", "share", "status"]))
        self.assertTrue(share.wants(["--home", "/x", "receive", "run"]))
        self.assertFalse(share.wants(["--json", "status"]))
        self.assertFalse(share.wants(["--home", "share", "status"]))


class Outbox(ShareCase):
    def test_manifest_has_counts_and_hashes_only(self):
        self.local_generation()
        share.set_switch(self.paths, "share", True)
        res = share.export(self.paths)
        self.assertEqual(res["offer"]["generation"], "gen-0001")
        self.assertEqual(res["offer"]["audience"], ["devices", "friends"])
        out = share.share_dir(self.paths, "outbox", res["offer"]["id"])
        self.assertEqual(sorted(os.listdir(out)), ["adapter.mock.json", "manifest.json"])
        m = read_json(os.path.join(out, "manifest.json"))
        self.assertEqual(m["adapter"]["sha256"], sha256_file(os.path.join(out, "adapter.mock.json")))
        self.assertEqual(m["adapter"]["chunks"], share.chunk_hashes(os.path.join(out, "adapter.mock.json")))
        self.assertFalse(m["private_data"])
        self.assertNotIn("trainer", m, "the daemon adds the node id when it signs")

        def strings(v):
            if isinstance(v, dict):
                for k, x in v.items():
                    yield k
                    yield from strings(x)
            elif isinstance(v, list):
                for x in v:
                    yield from strings(x)
            elif isinstance(v, str):
                yield v
        import re
        for text in strings(m):
            self.assertRegex(text, r"^[\w./:+-]{0,80}$", "only identifiers and hashes, never sentences")
        self.assertEqual(set(m["training"]), {"examples", "own_examples", "replay_examples", "valid", "kinds", "backend", "preset"})
        self.assertNotIn("from_user", json.dumps(m))
        self.assertIsNone(re.search(r"topic", json.dumps(m)))

    def test_own_code_runs_limit_the_audience_to_my_devices(self):
        self.local_generation(from_user=3)
        share.set_switch(self.paths, "share", True)
        self.assertEqual(share.export(self.paths)["offer"]["audience"], ["devices"])

    def test_nothing_offered_for_the_shipped_model_or_a_revoked_one(self):
        share.set_switch(self.paths, "share", True)
        self.assertEqual(share.export(self.paths)["reason"], "shipped_model")
        reg = self.local_generation()
        atomic_write_json(share.share_dir(self.paths, "revocations.json"), {"adapters": [reg.active()["sha256"]], "trainers": []})
        self.assertEqual(share.export(self.paths)["reason"], "revoked")


class Receive(ShareCase):
    def setUp(self):
        super().setUp()
        share.set_switch(self.paths, "devices", True)

    def test_better_version_from_my_device_is_adopted_with_provenance(self):
        offer = self.offer(name="Studio Mac")
        res = self.receive()
        self.assertEqual(res["outcome"], "adopted", res)
        reg = Registry(self.paths)
        gen = reg.active()["generation"]
        self.assertEqual(gen, res["generation"])
        meta = reg.meta(gen)
        self.assertEqual(meta["received"]["trainer"], offer["trainer"])
        self.assertEqual(meta["received"]["group"], "devices")
        self.assertEqual(meta["received"]["name"], "Studio Mac")
        hist = reg.history.entries()
        self.assertEqual(hist[-1]["kind"], "adopt")
        self.assertEqual(hist[-1]["received"]["adapter"], offer["id"])
        self.assertTrue(reg.history.verify()["ok"])
        self.assertEqual(share.notices(self.paths)[-1]["kind"], "received_adopted")
        self.assertEqual(share.inbox_entries(self.paths), [])
        self.assertFalse(os.listdir(share.share_dir(self.paths, "received")))
        self.assertEqual(read_jsonl(share.share_dir(self.paths, "results.jsonl"))[-1]["outcome"], "adopted")
        # Never shared again, and visibly received in the status.
        share.set_switch(self.paths, "share", True)
        self.assertEqual(share.export(self.paths)["reason"], "received_version")
        st = share.status(self.paths)
        self.assertTrue(st["active_received"])
        self.assertEqual(st["received"][-1]["kind"], "adopt")

    def test_local_work_on_top_of_a_received_version_names_it_in_the_parent(self):
        self.offer()
        received = self.receive()["generation"]
        reg = Registry(self.paths)
        cand = os.path.join(self.h.dir, "cand2")
        os.makedirs(cand)
        with open(os.path.join(cand, "adapter.mock.json"), "w") as f:
            json.dump({"skills": dict(SKILLS_GOOD, math=0.9)}, f)
        reg.install("gen-0009", cand, "adapter.mock.json", "mock", {"parent": received, "scores": {}})
        reg.adopt("gen-0009", {"data": {"train": 10, "from_user": 0}})
        share.set_switch(self.paths, "share", True)
        m = share.build_manifest(self.paths, "gen-0009")
        self.assertTrue(m["parent"]["received"])
        self.assertEqual(m["parent"]["generation"], received)
        self.assertTrue(m["parent"]["trainer"].startswith("12D3KooW"))

    def test_worse_version_is_discarded(self):
        self.offer(skills={a: 0.2 for a in AREAS})
        res = self.receive()
        self.assertEqual(res["outcome"], "rejected")
        reg = Registry(self.paths)
        self.assertIsNone(reg.active()["generation"])
        self.assertEqual(reg.stored(), [])
        self.assertEqual(reg.history.entries()[-1]["kind"], "reject")
        self.assertEqual(share.notices(self.paths)[-1]["kind"], "received_rejected")

    def test_a_second_copy_of_a_judged_version_is_not_judged_again(self):
        # Seen on two VMs: the daemon fetched the same adapter again while the engine was testing it.
        first = self.offer(skills={a: 0.2 for a in AREAS})
        self.assertEqual(self.receive()["outcome"], "rejected")
        entries = len(Registry(self.paths).history.entries())
        again = self.offer(skills={a: 0.2 for a in AREAS})
        self.assertEqual(again["id"], first["id"])
        self.assertEqual(self.receive()["status"], "nothing")
        self.assertEqual(share.inbox_entries(self.paths), [])
        self.assertEqual(len(Registry(self.paths).history.entries()), entries, "no second decision in the history")

    def test_oldest_arrival_is_judged_first(self):
        late = self.offer(skills={a: 0.2 for a in AREAS}, name="Late")
        early = self.offer(skills=dict(SKILLS_GOOD), name="Early")
        for sid, t in ((late["id"], 2000), (early["id"], 1000)):
            p = share.share_dir(self.paths, "inbox", sid, "state.json")
            st = read_json(p)
            st["receivedAt"] = t
            atomic_write_json(p, st)
        self.assertEqual(self.receive()["id"], early["id"])

    def test_unhealthy_version_is_rolled_back_and_deleted(self):
        self.offer(healthy=False)
        res = self.receive()
        self.assertEqual(res["outcome"], "rejected")
        self.assertIn("health check failed", res["reasons"][0])
        reg = Registry(self.paths)
        self.assertIsNone(reg.active()["generation"])
        self.assertEqual(reg.stored(), [])
        self.assertEqual([e["kind"] for e in reg.history.entries()], ["adopt", "auto_rollback"])

    def _tamper(self, fn):
        # Each case is a fresh arrival of the same bytes: forget the earlier case's decision.
        try:
            os.remove(share.share_dir(self.paths, "results.jsonl"))
        except FileNotFoundError:
            pass
        offer = self.offer()
        d = share.share_dir(self.paths, "inbox", offer["id"])
        fn(d)
        calls = []
        eng = self.engine()
        orig = eng.provider.served

        def served(*a):
            calls.append(a)
            return orig(*a)
        eng.provider.served = served
        res = self.receive(eng)
        self.assertEqual(res["outcome"], "rejected")
        self.assertEqual(calls, [], "nothing is loaded when a check fails")
        self.assertIsNone(Registry(self.paths).active()["generation"])
        return res["reasons"][0]

    def _edit(self, d, fn, name="envelope.json"):
        p = os.path.join(d, name)
        data = read_json(p)
        fn(data)
        atomic_write_json(p, data)

    def test_checks_before_loading(self):
        cases = {
            "different base model": lambda d: self._edit(d, lambda e: e["manifest"]["base"].update(base_sha256="0" * 64)),
            "different learning pack": lambda d: self._edit(d, lambda e: e["manifest"]["base"].update(pack_sha256="0" * 64)),
            "cannot be served here": lambda d: self._edit(d, lambda e: e["manifest"]["adapter"].update(format="mlx-adapter")),
            "hash does not match": lambda d: _write(os.path.join(d, "adapter.mock.json"), "r+b", b" "),
            "size is not the one announced": lambda d: _write(os.path.join(d, "adapter.mock.json"), "ab", b" "),
            "trainer named in the manifest": lambda d: self._edit(d, lambda e: e["manifest"].update(trainer="12D3KooWSomeoneElse")),
            "switched off": lambda d: self._edit(d, lambda s: s.update(group="friends"), "state.json"),
            "unexpected fields": None,
        }
        for words, fn in cases.items():
            with self.subTest(words):
                if fn is None:
                    bad = json.dumps({"skills": {"coding": 0.9}, "exec": "import os"}).encode()
                    import hashlib
                    sha = hashlib.sha256(bad).hexdigest()

                    def fn(d, bad=bad, sha=sha):
                        with open(os.path.join(d, "adapter.mock.json"), "wb") as f:
                            f.write(bad)
                        self._edit(d, lambda e: e["manifest"]["adapter"].update(sha256=sha, bytes=len(bad), chunks=[sha]))
                reason = self._tamper(fn)
                self.assertIn("before loading", reason)
                self.assertIn(words, reason)

    def test_signature_and_trust_are_checked_again_by_the_engine(self):
        # The daemon checked both before downloading; the engine checks them again from what the daemon left.
        cases = {
            "signature does not verify": lambda d: self._edit(d, lambda e: e["manifest"]["lora"].update(rank=4)),
            "signature does not verify ": lambda d: self._edit(d, lambda e: e["sigs"][0].update(sig="A" * 88)),
            "not a paired device": lambda d: atomic_write_json(os.path.join(self.paths.home, "hive", "learning.json"), {"devices": {}}),
        }
        for words, fn in cases.items():
            with self.subTest(words):
                reason = self._tamper(fn)
                self.assertIn("before loading", reason)
                self.assertIn(words.strip(), reason)
        # A friend must be marked trusted for learning in the daemon's own file.
        share.set_switch(self.paths, "friends", True)
        os.remove(share.share_dir(self.paths, "results.jsonl"))
        offer = self.offer(group="friends", name="Ana")
        social = os.path.join(self.paths.home, "hive", "social.json")
        data = read_json(social)
        data["friends"][offer["trainer"]]["learnTrusted"] = False
        atomic_write_json(social, data)
        res = self.receive()
        self.assertIn("not a friend trusted for learning", res["reasons"][0])

    def test_canonical_form_matches_the_daemon(self):
        # Values as JSON.stringify writes them (cross-checked with Node on real envelopes in hive/test/learn.test.mjs).
        self.assertEqual(share.canonical({"b": [1.0, 0.5, 1e-7, 0.0001, 1e21, None, True], "a": "\u00e9\n"}),
                         '{"a":"\u00e9\\n","b":[1,0.5,1e-7,0.0001,1e+21,null,true]}')
        pub = share.peer_public_key("12D3KooWAyrgi2CYkDjTvhccseStZGN2iz9z1bp6WwAknAGrPyFh")
        self.assertEqual(len(pub), 32)
        self.assertEqual(share.peer_id_of(pub), "12D3KooWAyrgi2CYkDjTvhccseStZGN2iz9z1bp6WwAknAGrPyFh")
        self.assertIsNone(share.peer_public_key("QmNotAnEd25519Key"))
        self.assertIsNone(share.peer_public_key("12D3KooW0OIl"))

    def test_private_version_from_a_friend_is_refused(self):
        share.set_switch(self.paths, "friends", True)
        offer = self.offer(group="friends")
        d = share.share_dir(self.paths, "inbox", offer["id"])
        self._edit(d, lambda e: e["manifest"].update(private_data=True))
        res = self.receive()
        self.assertIn("own devices", res["reasons"][0])


class Probe(ShareCase):
    pool = True

    def test_gain_on_the_suite_that_does_not_carry_over_is_refused(self):
        share.set_switch(self.paths, "devices", True)
        pack = Pack(self.paths.pack)
        probe = share.probe_items(self.paths, pack)
        self.assertEqual(len(probe), share.PROBE_SIZE)
        self.assertTrue(all(i["area"] == "probe" for i in probe))
        self.assertFalse({i["id"] for i in probe} & {i["id"] for i in pack.suite()})
        base = dict(BASE, probe=0.8)
        # Overfit to the public suite: much better there, much worse on items it could not have seen.
        self.offer(skills=dict(SKILLS_GOOD, probe=0.2))
        res = self.receive(self.engine(base, probe))
        self.assertEqual(res["outcome"], "rejected")
        self.assertTrue(any("worse on probe" in r for r in res["reasons"]), res["reasons"])
        # The same gain that also holds on the probe items is adopted.
        self.offer(skills=dict(SKILLS_GOOD, probe=0.8))
        self.assertEqual(self.receive(self.engine(base, probe))["outcome"], "adopted")

    def test_the_probe_subset_depends_on_this_computers_secret(self):
        pack = Pack(self.paths.pack)
        mine = [i["id"] for i in share.probe_items(self.paths, pack)]
        os.remove(self.paths.secret)
        other = [i["id"] for i in share.probe_items(self.paths, pack)]
        self.assertNotEqual(set(mine), set(other))

    def test_private_probe_keeps_only_own_heldout_exercises_while_receiving(self):
        rows = [{"id": "a1", "ok": True, "heldout": True, "source": "self", "task": "Write f.", "tests": "assert f() == 1"},
                {"id": "a2", "ok": True, "heldout": True, "source": "user", "task": "PRIVATE thing", "tests": "assert g() == 1"},
                {"id": "a3", "ok": True, "heldout": False, "source": "self", "task": "Write h.", "tests": "assert h() == 1"}]
        self.assertEqual(share.keep_probe(self.paths, rows), 0, "nothing kept while receiving is off")
        share.set_switch(self.paths, "devices", True)
        self.assertEqual(share.keep_probe(self.paths, rows), 1)
        kept = read_jsonl(share.share_dir(self.paths, "probe-private.jsonl"))
        self.assertEqual([k["id"] for k in kept], ["own-a1"])
        self.assertNotIn("PRIVATE", json.dumps(kept))
        ids = [i["id"] for i in share.probe_items(self.paths, Pack(self.paths.pack))]
        self.assertEqual(ids[0], "own-a1", "private items come first")


class Revocation(ShareCase):
    def test_revoked_version_is_rolled_back_deleted_and_reported(self):
        share.set_switch(self.paths, "devices", True)
        offer = self.offer(name="Laptop")
        gen = self.receive()["generation"]
        reg = Registry(self.paths)
        self.assertEqual(reg.active()["generation"], gen)
        atomic_write_json(share.share_dir(self.paths, "revocations.json"), {"adapters": [offer["id"]], "trainers": [], "ts": 1})
        from learn.cli import serve_args
        self.assertEqual(serve_args(self.paths)["args"], [], "never served again, even before the rollback")
        res = share.sync(self.paths)
        self.assertEqual(res["revocations"]["rolled_back"], {"from": gen, "to": None})
        self.assertIsNone(reg.active()["generation"])
        self.assertNotIn(gen, reg.stored())
        self.assertFalse(os.path.exists(self.paths.adapter_dir(gen)))
        self.assertEqual(reg.history.entries()[-1]["kind"], "auto_rollback")
        self.assertEqual(share.notices(self.paths)[-1]["kind"], "revoked")
        # A new offer of the same adapter is dropped.
        self.offer(name="Laptop")
        share.sync(self.paths)
        self.assertEqual(share.inbox_entries(self.paths), [])

    def test_rollback_goes_to_what_was_in_use_before(self):
        reg = self.local_generation()
        reg.rollback("base")
        share.set_switch(self.paths, "devices", True)
        offer = self.offer()
        gen = self.receive()["generation"]
        atomic_write_json(share.share_dir(self.paths, "revocations.json"), {"adapters": [offer["id"]], "trainers": []})
        res = share.enforce_revocations(self.paths)
        self.assertEqual(res["rolled_back"], {"from": gen, "to": None}, "the original model was in use before, not gen-0001")
        self.assertIn("gen-0001", reg.stored())

    def test_revoking_a_trainer_removes_its_versions(self):
        share.set_switch(self.paths, "devices", True)
        offer = self.offer()
        gen = self.receive()["generation"]
        atomic_write_json(share.share_dir(self.paths, "revocations.json"), {"adapters": [], "trainers": [offer["trainer"]], "ts": 1})
        share.enforce_revocations(self.paths)
        self.assertNotIn(gen, Registry(self.paths).stored())


class Cli(unittest.TestCase):
    def test_commands_and_forget(self):
        h = TempHome(settings=make_mock_settings(BASE), per_area=24)
        try:
            code, out, _ = h.cli("share", "status")
            self.assertEqual(code, 0)
            self.assertFalse(out["switches"]["share"])
            code, out, _ = h.cli("share", "set", "devices", "on")
            self.assertTrue(out["switches"]["receive"]["devices"])
            code, out, p = h.cli("receive", "mock-offer", "--name", "Desk")
            self.assertEqual(code, 0, p.stderr)
            code, out, _ = h.cli("receive", "run", "--now")
            self.assertEqual(out["outcome"], "adopted")
            code, out, _ = h.cli("share", "set", "nope", "on")
            self.assertEqual(code, 1)
            code, out, _ = h.cli("forget")
            self.assertEqual(code, 0)
            self.assertIn("share", out["removed"])
            self.assertFalse(os.path.exists(os.path.join(h.paths.root, "share")))
            code, out, _ = h.cli("status")
            self.assertIsNone(out["active"]["generation"])
        finally:
            h.cleanup()


if __name__ == "__main__":
    unittest.main()
