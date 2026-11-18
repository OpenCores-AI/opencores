"""The model client and the private evaluation server, against a small fake OpenAI-compatible server on
127.0.0.1 (no model is loaded), and the hand-over hooks."""
import json
import os
import socket
import sys
import tempfile
import unittest

from .helpers import TempHome, rmtree
from learn.model import CachedClient, ModelError, OpenAIClient
from learn.serving import Serving, ServingError, adapter_args
from learn.settings import load

FAKE_SERVER = r'''
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
args = sys.argv[1:]
port = int(args[args.index("--port") + 1])
adapter = args[args.index("--lora") + 1] if "--lora" in args else "none"
class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass
    def do_GET(self):
        body = b'{"status": "ok"}' if self.path == "/health" else json.dumps({"build_info": "fake-1"}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["content-length"])))
        text = "<think>hidden</think>adapter=" + adapter + " seed=" + str(req.get("seed")) + " think=" + str(req["chat_template_kwargs"]["enable_thinking"])
        body = json.dumps({"choices": [{"message": {"role": "assistant", "content": text}}]}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(body)
HTTPServer(("127.0.0.1", port), H).serve_forever()
'''


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class Serve(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(settings={}, pack=False)
        self.script = os.path.join(self.h.dir, "fake_server.py")
        with open(self.script, "w") as f:
            f.write(FAKE_SERVER)
        self.port = free_port()
        self.log = os.path.join(self.h.dir, "hooks.log")
        self.h.write_settings({"hooks": {
            "eval_server": [sys.executable, self.script, "--port", "{port}", "{adapter_args}"], "eval_port": self.port,
            "stop_serving": ["/bin/sh", "-c", f"echo stop >> '{self.log}'"],
            "start_serving": ["/bin/sh", "-c", f"echo start >> '{self.log}'"]}})
        self.s = Serving(self.h.paths, load(self.h.paths), log=lambda m: None)

    def tearDown(self):
        self.h.cleanup()

    def test_private_server_and_client(self):
        with self.s.private_server(["--lora", "/tmp/a.gguf"]) as c:
            self.assertTrue(c.healthy())
            self.assertEqual(c.runtime_id(), "fake-1")
            out = c.chat([{"role": "user", "content": "hi"}], n=2, seed=10)
            self.assertEqual(out, ["adapter=/tmp/a.gguf seed=10 think=False", "adapter=/tmp/a.gguf seed=11 think=False"])
        with socket.socket() as sk:  # the server is gone afterwards
            self.assertNotEqual(sk.connect_ex(("127.0.0.1", self.port)), 0)

    def test_cached_client_replays(self):
        d = tempfile.mkdtemp()
        try:
            with self.s.private_server([]) as c:
                cc = CachedClient(c, os.path.join(d, "calls.jsonl"))
                first = cc.chat([{"role": "user", "content": "x"}], n=2, seed=3)
            cc2 = CachedClient(OpenAIClient(f"http://127.0.0.1:{self.port}/v1", retries=0, timeout=2),
                               os.path.join(d, "calls.jsonl"))
            cc2.inner.identity = c.identity  # same server identity, now stopped: answers must come from the cache
            self.assertEqual(cc2.chat([{"role": "user", "content": "x"}], n=2, seed=3), first)
        finally:
            rmtree(d)

    def test_only_local_endpoints(self):
        with self.assertRaises(ModelError):
            OpenAIClient("https://api.example.com/v1")
        with self.assertRaises(ModelError):
            OpenAIClient("http://192.168.1.10:8791/v1")

    def test_handover(self):
        self.s.pause("train")
        self.s.pause("eval")  # already paused: no second stop
        self.assertTrue(os.path.exists(self.h.paths.handover))
        self.assertTrue(self.s.resume())
        self.assertFalse(self.s.resume())
        with open(self.log) as f:
            self.assertEqual(f.read().split(), ["stop", "start"])

    def test_recover_ignores_a_live_engine(self):
        with open(self.h.paths.handover, "w") as f:
            json.dump({"pid": os.getppid(), "since": 0, "reason": "train"}, f)
        self.assertFalse(self.s.recover())
        with open(self.h.paths.handover, "w") as f:
            json.dump({"pid": 999999, "since": 0, "reason": "train"}, f)
        self.assertTrue(self.s.recover())

    def test_failed_hook_raises(self):
        self.h.write_settings({"hooks": {"stop_serving": ["/bin/sh", "-c", "exit 4"]}})
        s = Serving(self.h.paths, load(self.h.paths), log=lambda m: None)
        with self.assertRaises(ServingError):
            s.pause("train")

    def test_adapter_args(self):
        self.assertEqual(adapter_args("gguf-lora", "/a/adapter.gguf"), ["--lora", "/a/adapter.gguf"])
        self.assertEqual(adapter_args("mlx-adapter", "/a/x/adapters.safetensors"), ["--adapter-path", "/a/x"])
        self.assertEqual(adapter_args(None, None), [])


if __name__ == "__main__":
    unittest.main()
