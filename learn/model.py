"""Talking to the local model. Only 127.0.0.1 endpoints are used: the app's llama-server, or a private
server the engine starts for evaluation. Standard library only (urllib)."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

from .jsonio import append_jsonl, dumps, read_jsonl, sha256_text
from .textutil import strip_think


class ModelError(RuntimeError):
    pass


def _local_only(url):
    host = urllib.parse.urlparse(url).hostname or ""
    if host not in ("127.0.0.1", "localhost", "::1"):
        raise ModelError(f"refusing a non-local model endpoint: {host}")


class OpenAIClient:
    """chat() returns a list of n answer texts with the reasoning removed. llama-server answers one choice
    per request, so n samples are n requests with seeds seed, seed+1, ..."""

    def __init__(self, base_url, model="core", timeout=600, retries=3, parallel=1):
        _local_only(base_url)
        self.base_url = base_url.rstrip("/")
        self.model, self.timeout, self.retries = model, timeout, retries
        # How many independent samples may be requested at once (llama-server serves several slots; the
        # practice phase asks for 2 test suites and 5 attempts per exercise). Greedy evaluation asks one at a time.
        self.parallel = max(1, int(parallel or 1))
        # The engine talks to 127.0.0.1 only; never through a proxy from the environment.
        self._opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def identity(self):
        return f"openai:{self.base_url}:{self.model}"

    def _post(self, path, body):
        req = urllib.request.Request(self.base_url + path, data=json.dumps(body).encode(),
                                     headers={"content-type": "application/json"}, method="POST")
        last = None
        for attempt in range(self.retries + 1):
            try:
                with self._opener.open(req, timeout=self.timeout) as r:
                    return json.loads(r.read().decode())
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
                last = e
                if attempt < self.retries:
                    time.sleep(2 * (attempt + 1))
        raise ModelError(f"model request failed: {last}")

    def chat(self, messages, n=1, temperature=0.0, top_p=1.0, max_tokens=512, seed=0, think=False):
        return [t for t, _ in self.chat_full(messages, n, temperature, top_p, max_tokens, seed, think)]

    def chat_full(self, messages, n=1, temperature=0.0, top_p=1.0, max_tokens=512, seed=0, think=False):
        """Like chat(), with the completion token count of each answer: [(text, tokens or None)]."""
        out = []
        for i in range(n):
            body = {"model": self.model, "messages": messages, "temperature": temperature, "top_p": top_p,
                    "max_tokens": max_tokens, "seed": seed + i, "stream": False,
                    "chat_template_kwargs": {"enable_thinking": bool(think)}}
            data = self._post("/chat/completions", body)
            try:
                msg = data["choices"][0]["message"]
            except (KeyError, IndexError, TypeError):
                raise ModelError("unexpected answer from the model server")
            out.append((strip_think(msg.get("content") or ""), (data.get("usage") or {}).get("completion_tokens")))
        return out

    def healthy(self, timeout=5):
        root = self.base_url[:-3] if self.base_url.endswith("/v1") else self.base_url
        try:
            with self._opener.open(root + "/health", timeout=timeout) as r:
                return r.status == 200
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            return False

    def runtime_id(self):
        """Build information of the server, used in the eval cache key (llama-server GET /props)."""
        root = self.base_url[:-3] if self.base_url.endswith("/v1") else self.base_url
        try:
            with self._opener.open(root + "/props", timeout=5) as r:
                props = json.loads(r.read().decode())
            return str(props.get("build_info") or "unknown")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, json.JSONDecodeError):
            return "unknown"


class CachedClient:
    """Stores every answer in an append-only file keyed by the request. A generation killed in the middle
    of an exercise replays the answers it already had instead of asking again, so restarts cost nothing
    and give the same result as an uninterrupted run."""

    def __init__(self, inner, path):
        self.inner, self.path = inner, path
        self.cache = {r["k"]: r["v"] for r in read_jsonl(path) if "k" in r}

    def identity(self):
        return self.inner.identity()

    def chat(self, messages, n=1, temperature=0.0, top_p=1.0, max_tokens=512, seed=0, think=False):
        keys = [sha256_text(dumps([self.inner.identity(), messages, temperature, top_p, max_tokens, seed + i, think]))
                for i in range(n)]
        missing = [i for i in range(n) if keys[i] not in self.cache]

        def one(i):
            return self.inner.chat(messages, 1, temperature, top_p, max_tokens, seed + i, think)[0]

        par = min(len(missing), getattr(self.inner, "parallel", 1))
        if par > 1:
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(par) as ex:
                answers = list(ex.map(one, missing))
        else:
            answers = []
            for i in missing:
                answers.append(one(i))
                append_jsonl(self.path, {"k": keys[i], "v": answers[-1]})
                self.cache[keys[i]] = answers[-1]
        if par > 1:
            for i, v in zip(missing, answers):
                append_jsonl(self.path, {"k": keys[i], "v": v})
                self.cache[keys[i]] = v
        return [self.cache[k] for k in keys]

    def healthy(self, timeout=5):
        return self.inner.healthy(timeout)

    def runtime_id(self):
        return self.inner.runtime_id()


def remove_cache(path):
    try:
        os.remove(path)
    except FileNotFoundError:
        pass
