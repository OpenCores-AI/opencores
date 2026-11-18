"""Contribution, client side (learn/contribute.py), against a fake project server on 127.0.0.1 that checks
every signature the way the real one does."""
import base64
import contextlib
import io
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .helpers import TempHome, rmtree
from learn import contribute as C
from learn import contribute_ed25519 as ed
from learn.jsonio import append_jsonl, atomic_write_jsonl, read_jsonl
from learn.sandbox import Runner
from learn.testing import MockModel
from learn.verify import practice_one, spec_key

RUNNER = Runner(min_level="hook")
CFG = {"n_solve": 5, "n_verify": 2, "min_asserts": 6, "mutation_threshold": 0.7}
_ROWS = None


def verified_rows():
    """Real verified rows from the mock model (practice_one with the real acceptance rule), one per distinct
    exercise, with their specs."""
    global _ROWS
    if _ROWS is None:
        out, seen = [], set()
        model = MockModel(solve_skill=0.8)
        for seed in range(40):
            spec = {"kind": "topic", "topic": "sorting", "context": "a farm", "level": 3, "seed_id": f"s{seed}", "i": seed, "source": "self"}
            row = practice_one(model, spec, RUNNER, CFG, seed=seed)
            if row["ok"] and row["id"] not in seen:
                seen.add(row["id"])
                row["heldout"] = False
                out.append((row, spec))
            if len(out) >= 4:  # the mock bank has four exercises
                break
        _ROWS = out
    return [(json.loads(json.dumps(r)), dict(s)) for r, s in _ROWS]


class FakeServer:
    """Verifies signatures like src/ingest/protocol.mjs and records what it receives."""

    def __init__(self):
        self.batches, self.deletions, self.fail = [], [], []
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if outer.fail:
                    code, extra = outer.fail.pop(0)
                    return self._send(code, {"ok": False, "error": "test"}, extra)
                domain = C.SIGN_BATCH if self.path == "/v1/contributions" else C.SIGN_DELETE
                pub, sig = base64.b64decode(body["pub"]), base64.b64decode(body["sig"])
                if not ed.verify(pub, domain + body["payload"].encode(), sig):
                    return self._send(401, {"ok": False, "error": "bad_signature"})
                payload = json.loads(body["payload"])
                if payload["installation"] != C.installation_id(pub):
                    return self._send(400, {"ok": False, "error": "installation_mismatch"})
                if self.path == "/v1/contributions":
                    outer.batches.append(payload)
                    return self._send(200, {"ok": True, "stored": len(payload["items"]), "rejected": []})
                outer.deletions.append(payload)
                return self._send(200, {"ok": True, "removed": 1})

            def _send(self, code, obj, headers=None):
                data = json.dumps(obj).encode()
                self.send_response(code)
                for k, v in (headers or {}).items():
                    self.send_header(k, v)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Base(unittest.TestCase):
    def setUp(self):
        os.environ.pop("OPENCORES_CONTRIBUTE_URL", None)
        os.environ.pop("OPENCORES_CONTRIBUTE_HOME", None)
        self.h = TempHome()
        self.paths = self.h.paths
        self.server = FakeServer()
        self.gen = self.paths.p("work", "gen-0001")
        os.makedirs(self.gen)

    def tearDown(self):
        self.server.close()
        rmtree(self.h.dir)

    def put(self, rows):
        for r, s in rows:
            append_jsonl(os.path.join(self.gen, "selfgen.jsonl"), r)
            append_jsonl(os.path.join(self.gen, "specs.jsonl"), s)

    def on(self, tier2=False):
        C.answer_first_question(self.paths, True)
        C.set_server(self.paths, self.server.url)
        if tier2:
            C.set_switch(self.paths, "tier2", True)


class OffByDefault(Base):
    def test_nothing_happens_until_the_user_says_yes(self):
        self.put(verified_rows())
        st = C.status(self.paths)
        self.assertFalse(st["asked"])
        self.assertFalse(st["on"])
        self.assertFalse(st["tier2"])
        self.assertEqual(C.collect(self.paths)["queued"], 0)
        C.set_server(self.paths, self.server.url)
        self.assertEqual(C.send(self.paths, now=True)["status"], "off")
        self.assertEqual(C.tick(self.paths), {"status": "off"})
        self.assertEqual(self.server.batches, [])
        self.assertIsNone(C.identity(self.paths, create=False), "no key is made before the user agrees")

    def test_no_means_no(self):
        C.answer_first_question(self.paths, False)
        st = C.status(self.paths)
        self.assertTrue(st["asked"])
        self.assertFalse(st["on"])

    def test_yes_means_tier_one_only(self):
        C.answer_first_question(self.paths, True)
        st = C.status(self.paths)
        self.assertTrue(st["on"])
        self.assertFalse(st["tier2"])

    def test_no_server_no_sending(self):
        self.put(verified_rows())
        C.answer_first_question(self.paths, True)
        self.assertGreater(C.collect(self.paths)["queued"], 0)
        self.assertEqual(C.send(self.paths, now=True)["status"], "no_server")
        self.assertFalse(C.status(self.paths)["available"])

    def test_only_https_or_this_computer(self):
        with self.assertRaises(ValueError):
            C.set_server(self.paths, "http://203.0.113.5:8090")
        self.assertIsNone(C.server_url(self.paths))
        self.assertEqual(C.set_server(self.paths, "https://contrib.example.org/"), "https://contrib.example.org")


class Tiers(Base):
    def rows_of_every_kind(self):
        rows = verified_rows()
        self.assertGreaterEqual(len(rows), 4)
        (t1, s1), (t2, s2), (u, su), (p, sp) = rows[:4]
        su = dict(su, kind="user", source="user", seed={"request": "please help me sort my list of prices", "failed_code": "x = 1",
                                                       "final_code": None, "error": "NameError"})
        u.update(kind="user", source="user", key=spec_key(su))
        sp = dict(sp, kind="practice", task="an earlier task")
        p.update(kind="practice", key=spec_key(sp))
        held = json.loads(json.dumps(t2))
        held.update(id="ffff000011112222", heldout=True)
        return [(t1, s1), (t2, s2), (u, su), (p, sp), (held, s2)]

    def test_tier_one_sends_only_self_made_topic_exercises(self):
        self.put(self.rows_of_every_kind())
        self.on()
        res = C.collect(self.paths)
        q = read_jsonl(C.cdir(self.paths, "queue.jsonl"))
        self.assertEqual(res["queued"], 2)
        self.assertEqual({i["tier"] for i in q}, {1})
        self.assertEqual({i["kind"] for i in q}, {"topic"})
        self.assertNotIn("ffff000011112222", {i["id"] for i in q}, "held-out (private probe) items never leave")

    def test_tier_two_adds_user_and_practice_rows(self):
        self.put(self.rows_of_every_kind())
        self.on(tier2=True)
        C.collect(self.paths)
        q = read_jsonl(C.cdir(self.paths, "queue.jsonl"))
        self.assertEqual(sorted(i["kind"] for i in q), ["practice", "topic", "topic", "user"])
        self.assertEqual({i["tier"] for i in q if i["kind"] != "topic"}, {2})
        C.set_switch(self.paths, "tier2", False)
        q = read_jsonl(C.cdir(self.paths, "queue.jsonl"))
        self.assertEqual({i["tier"] for i in q}, {1}, "switching tier 2 off drops what waits")

    def test_user_row_that_repeats_the_request_is_dropped(self):
        rows = self.rows_of_every_kind()
        u, su = rows[2]
        su["seed"]["request"] = u["task"]  # the exercise copies the user's request word for word
        u["key"] = spec_key(su)
        self.put([rows[2]])
        self.on(tier2=True)
        res = C.collect(self.paths)
        self.assertEqual(res["queued"], 0)
        self.assertEqual(res["dropped"], {"repeats_your_request_or_code": 1})

    def test_user_row_without_its_seed_is_not_sent(self):
        rows = self.rows_of_every_kind()
        u, _ = rows[2]
        append_jsonl(os.path.join(self.gen, "selfgen.jsonl"), u)  # no spec: the original request cannot be checked
        self.on(tier2=True)
        self.assertEqual(C.collect(self.paths)["dropped"], {"source_unknown": 1})

    def test_scrubber_applies_to_tier_one_too(self):
        r, s = verified_rows()[0]
        r["task"] += " Report problems to ops@acme-corp.com."
        self.put([(r, s)])
        self.on()
        self.assertEqual(C.collect(self.paths)["dropped"], {"email": 1})
        self.assertEqual(C.status(self.paths)["counters"].get("dropped_email"), 1)

    def test_switching_off_empties_the_queue(self):
        self.put(verified_rows())
        self.on()
        C.collect(self.paths)
        self.assertGreater(sum(C.status(self.paths)["waiting"].values()), 0)
        C.set_switch(self.paths, "on", False)
        self.assertEqual(sum(C.status(self.paths)["waiting"].values()), 0)


class Sending(Base):
    def test_preview_is_exactly_what_is_sent(self):
        self.put(verified_rows())
        self.on()
        pv = C.preview(self.paths)
        self.assertEqual(self.server.batches, [], "preview sends nothing")
        self.assertIsNotNone(pv["payload"])
        res = C.send(self.paths, now=True)
        self.assertEqual(res["status"], "sent")
        sent = self.server.batches[0]
        self.assertEqual(sent["items"], pv["payload"]["items"])
        self.assertEqual(sent["installation"], pv["installation"])

    def test_what_goes_on_the_wire(self):
        self.put(verified_rows())
        self.on()
        C.send(self.paths, now=True)
        payload = self.server.batches[0]
        self.assertEqual(set(payload), {"v", "aud", "installation", "batch", "ts", "app_version", "items"})
        for it in payload["items"]:
            self.assertEqual(set(it), {"id", "tier", "kind", "topic", "task", "tests", "solution", "attempts", "mutation_score",
                                       "pass_rate", "model", "adapter", "engine"})
            for a in it["attempts"]:
                self.assertEqual(set(a), {"code", "ok", "error"}, "raw test logs (with interpreter paths) are never sent")
        text = json.dumps(payload)
        self.assertNotIn(os.path.expanduser("~"), text)
        self.assertNotIn(self.h.dir, text)

    def test_local_log_has_the_exact_payload(self):
        self.put(verified_rows())
        self.on()
        C.send(self.paths, now=True)
        log = read_jsonl(C.cdir(self.paths, "sent.jsonl"))
        self.assertEqual(len(log), 1)
        self.assertEqual(json.loads(log[0]["payload"]), self.server.batches[0])
        self.assertEqual(C.status(self.paths)["sent_items"], len(self.server.batches[0]["items"]))
        self.assertNotIn("payload", C.log(self.paths)["batches"][0])
        self.assertIn("payload", C.log(self.paths, full=True)["batches"][0])

    def test_nothing_is_sent_twice(self):
        self.put(verified_rows())
        self.on()
        C.send(self.paths, now=True)
        C.collect(self.paths)
        self.assertEqual(C.send(self.paths, now=True)["status"], "empty")
        self.assertEqual(len(self.server.batches), 1)

    def test_tick_waits_for_a_full_batch(self):
        self.put(verified_rows()[:2])
        self.on()
        res = C.tick(self.paths)
        self.assertEqual(res["send"]["status"], "collecting")
        self.assertEqual(self.server.batches, [])

    def test_backoff_after_a_server_error(self):
        self.put(verified_rows())
        self.on()
        self.server.fail = [(500, {})]
        res = C.send(self.paths, now=True)
        self.assertEqual(res["status"], "retry_later")
        self.assertGreater(res["next_attempt"], 0)
        self.assertEqual(C.send(self.paths)["status"], "waiting", "no retry before the backoff ends")
        self.assertGreater(sum(C.status(self.paths)["waiting"].values()), 0, "the items are kept")
        self.assertEqual(C.send(self.paths, now=True)["status"], "sent")
        st = C._state(self.paths)
        self.assertEqual(st["failures"], 0)

    def test_retry_after_is_honoured(self):
        import time
        self.put(verified_rows())
        self.on()
        self.server.fail = [(429, {"Retry-After": "7200"})]
        res = C.send(self.paths, now=True)
        self.assertGreaterEqual(res["next_attempt"], time.time() + 7000)

    def test_unreachable_server(self):
        self.put(verified_rows())
        self.on()
        C.set_server(self.paths, "http://127.0.0.1:9")
        self.assertEqual(C.send(self.paths, now=True)["status"], "retry_later")

    def test_refused_batch_is_dropped_not_retried(self):
        self.put(verified_rows())
        self.on()
        self.server.fail = [(400, {})]
        self.assertEqual(C.send(self.paths, now=True)["status"], "refused")
        self.assertEqual(sum(C.status(self.paths)["waiting"].values()), 0)
        self.assertNotIn("payload", read_jsonl(C.cdir(self.paths, "sent.jsonl"))[0])


class Identity(Base):
    def test_rotate_and_forget(self):
        self.put(verified_rows())
        self.on()
        C.send(self.paths, now=True)
        first = C.status(self.paths)["installation"]
        rot = C.rotate(self.paths)
        self.assertNotEqual(rot["id"], first)
        self.assertEqual(rot["previous"], [first])
        res = C.forget(self.paths)
        self.assertTrue(res["ok"])
        self.assertEqual({d["installation"] for d in self.server.deletions}, {first, rot["id"]},
                         "deletion is requested for every key, each request signed by that key")
        self.assertFalse(os.path.exists(C.cdir(self.paths, "identity.json")))
        self.assertFalse(os.path.exists(C.cdir(self.paths, "sent.jsonl")))
        st = C.status(self.paths)
        self.assertFalse(st["on"])
        self.assertTrue(st["asked"], "the question is not asked again after forget")

    def test_forget_while_the_server_is_down_keeps_the_keys_until_it_works(self):
        self.put(verified_rows())
        self.on()
        C.send(self.paths, now=True)
        url = self.server.url
        C.set_server(self.paths, "http://127.0.0.1:9")
        res = C.forget(self.paths)
        self.assertFalse(res["ok"])
        self.assertTrue(C.status(self.paths)["deletion_pending"])
        self.assertIsNotNone(C.identity(self.paths, create=False))
        C.set_server(self.paths, url)
        out = C.tick(self.paths)
        self.assertTrue(out["forget"]["ok"])
        self.assertEqual(len(self.server.deletions), 1)
        self.assertIsNone(C.identity(self.paths, create=False))

    def test_forget_with_nothing_sent_only_cleans_up(self):
        self.on()
        C.identity(self.paths)
        self.assertTrue(C.forget(self.paths)["ok"])
        self.assertEqual(self.server.deletions, [])

    def test_identity_file_is_private(self):
        self.on()
        C.identity(self.paths)
        mode = os.stat(C.cdir(self.paths, "identity.json")).st_mode & 0o777
        self.assertEqual(mode, 0o600)


class Ed25519(unittest.TestCase):
    def test_rfc8032_vectors(self):
        cases = [
            ("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
             "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a", "",
             "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"),
            ("4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
             "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c", "72",
             "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"),
        ]
        for sk, pk, msg, sig in cases:
            sk, pk, msg, sig = map(bytes.fromhex, (sk, pk, msg, sig))
            self.assertEqual(ed.public_key(sk), pk)
            self.assertEqual(ed.sign(sk, msg), sig)
            self.assertTrue(ed.verify(pk, msg, sig))
            self.assertFalse(ed.verify(pk, msg + b"x", sig))
            self.assertFalse(ed.verify(pk, msg, sig[:-1] + bytes([sig[-1] ^ 1])))
        self.assertFalse(ed.verify(b"short", b"", b"\0" * 64))
        self.assertFalse(ed.verify(b"\0" * 32, b"", b"garbage"))


class Cli(Base):
    def run_cli(self, *args):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = C.main(["--json", "--home", self.paths.root, "contribute", *args])
        return code, json.loads(buf.getvalue())

    def test_commands(self):
        os.environ["OPENCORES_CONTRIBUTE_HOME"] = C.cdir(self.paths)
        try:
            self.put(verified_rows())
            code, st = self.run_cli("status")
            self.assertEqual((code, st["on"]), (0, False))
            self.assertEqual(self.run_cli("tier", "2")[0], 1, "tier 2 needs contribution on")
            code, st = self.run_cli("on")
            self.assertTrue(st["on"])
            code, st = self.run_cli("tier", "2")
            self.assertTrue(st["tier2"])
            self.run_cli("server", self.server.url)
            code, pv = self.run_cli("preview")
            self.assertGreater(len(pv["payload"]["items"]), 0)
            code, res = self.run_cli("send")
            self.assertEqual((code, res["status"]), (0, "sent"))
            code, lg = self.run_cli("log")
            self.assertEqual(len(lg["batches"]), 1)
            code, res = self.run_cli("forget")
            self.assertEqual(code, 0)
            code, st = self.run_cli("off")
            self.assertFalse(st["on"])
            self.assertTrue(C.wants(["--json", "contribute", "status"]))
            self.assertTrue(C.wants(["--home", "x", "contribute"]))
            self.assertFalse(C.wants(["status"]))
        finally:
            os.environ.pop("OPENCORES_CONTRIBUTE_HOME", None)


if __name__ == "__main__":
    unittest.main()
