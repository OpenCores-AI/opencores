# OpenCores

OpenCores is an AI lab's local app and open models (Core-1 mini, Core-1 and Core-1 Pro) that run
on your own computer through llama.cpp. Before answering, it checks the code the model wrote
against the examples in your request.

There is no account: chats, files and settings stay in `~/.opencores` on your machine, and the
model runs locally. This is an early version.

## What it does

- **Local chat** with projects, chat history and search, served by llama.cpp's `llama-server`.
- **Checks when answering.** When an answer contains a Python function and your request gives
  examples (`>>> f(2)` / `4`, `f(2) == 4` or `assert` lines), the code runs on those examples in
  a sandbox (no network, no access to your files). If an example fails, the model gets the real
  error and fixes the code, up to two times, and a note tells you whether the final version
  passed. An opt-in switch also double-checks maths answers with a short computed program.
- **Tools:** web research (DuckDuckGo), a Python code tool, scheduled tasks, saved pages,
  skills, memory notes and local knowledge (keyword search over your files).
- **Offline use:** downloadable map areas (Protomaps), and a built-in emergency and survival
  knowledge pack in English and Spanish compiled from cited official sources.
- **Use the model from other tools:** an OpenAI-compatible API (`/api/v1`), with
  `opencores connect` helpers for opencode, aider and other clients.
- **Hive:** a peer-to-peer network (libp2p, in `hive/`) where idle computers can answer questions
  for each other. A question goes out only when you ask for it or when the local model is stuck,
  and the chat shows the exact text sent. `opencores hive off` opts out; `opencores telemetry off`
  stops the anonymous statistics heartbeat (hardware and speed counters, never chats).
- **On-device learning (opt-in experiment):** while the computer is idle and on mains power,
  the model can practise on self-checked exercises and train a small LoRA adapter, which is kept
  only if it passes a fixed held-out check. It is off until you agree, and in tests so far it has
  not produced a measurable gain.
- **15 interface languages**, a passphrase lock, a low-power mode and signed updates.

## Models

| Model | Repository | Default file | Chosen by the installer when |
|---|---|---|---|
| Core-1 mini (4B) | [dtrejopizzo/Core-1-mini-GGUF](https://huggingface.co/dtrejopizzo/Core-1-mini-GGUF) | `Core-1-mini-Q5_K_M.gguf` (3.1 GB) | the computer has less than 16 GiB of memory |
| Core-1 (9B) | [dtrejopizzo/Core-1-GGUF](https://huggingface.co/dtrejopizzo/Core-1-GGUF) | `Core-1-Q6_K.gguf` (7.4 GB) | the computer has 16 GiB or more |
| Core-1 Pro | [dtrejopizzo/Core-1-Pro-GGUF](https://huggingface.co/dtrejopizzo/Core-1-Pro-GGUF) | `Core-1-Pro-Q4_K_M.gguf` | not chosen automatically; install it with `OPENCORES_MODEL_URL` (below) |

The same namespace also holds the non-GGUF repositories (`Core-1-mini`, `Core-1`, `Core-1-Pro`)
and the LoRA adapters (`Core-1-mini-LoRA`, `Core-1-LoRA`, `Core-1-Pro-LoRA`).
Other quantisations of Core-1 mini and Core-1 (Q6_K, Q8_0, Q5_K_M) can be chosen with
`OPENCORES_MODEL_FILE=<file>`; `node scripts/models.mjs files` lists them.

**Model weights are hosted on Hugging Face, not in this repository.** The file names and the
Hugging Face namespace are set in one place, [`lib/models.json`](lib/models.json);
`OPENCORES_HF_NAMESPACE` overrides the namespace.

## Requirements

- macOS or Linux (x64 or arm64)
- Node.js 20 or newer, npm, git and curl
- Python 3 (for the code checks, the code tool and the learning engine)
- macOS: Homebrew, used to install llama.cpp if `llama-server` is missing
- Free disk: about 3.5 GB for Core-1 mini or 8 GB for Core-1, plus any map areas you download

## Install and run

```sh
git clone https://github.com/OpenCores-AI/opencores.git
cd opencores
./install.sh          # no sudo; installs llama.cpp if needed, downloads the model, builds the app
opencores start       # model server (port 8791), hive process (8792) and app (8790)
opencores open        # opens http://127.0.0.1:8790
```

The installer picks the model by memory size, downloads it to `~/.opencores/models`, runs
`npm ci && npm run build`, writes `~/.opencores/config.json` and links the `opencores` command into
`~/.local/bin`. Useful options:

```sh
OPENCORES_MODEL_FILE=Core-1-mini-Q6_K.gguf ./install.sh            # another listed file
OPENCORES_MODEL_URL=https://huggingface.co/dtrejopizzo/Core-1-Pro-GGUF/resolve/main/Core-1-Pro-Q4_K_M.gguf ./install.sh
OPENCORES_MODEL_PATH=/path/to/model.gguf ./install.sh             # a GGUF file you already have
```

Other commands: `opencores stop`, `opencores status`, `opencores logs`, `opencores key` (API key for
other tools), `opencores hive on|off`, `opencores learn on|off|status`, `opencores model upgrade`,
`opencores update`. The app asks you to accept the [Terms](TERMS.md), the
[Usage Policy](USAGE_POLICY.md) and the [Disclaimer](DISCLAIMER.md) on first use.

The models are small and can be wrong. Nothing the app shows is medical, legal or other
professional advice; in an emergency, contact your local emergency services first.

## Development and tests

```sh
npm ci
npx tsc --noEmit                          # type-check
npm run check:i18n                        # every language has every message
npm run test:cron                         # schedule phrase parser
npm run build && npm run test:api         # API checks against a mock model and a mock hive (no llama.cpp)
npm run build && npm run test:ui          # the UI in headless Chrome (needs Chrome or Chromium)
python3 -m unittest discover -s learn/tests -t .   # learning engine, standard library only
(cd hive && npm ci && npm test)           # hive daemon
```

The tests use a temporary data folder, never touch `~/.opencores`, and make no network calls
outside 127.0.0.1. `TEST_PORT` changes the port `test:api` uses (default 18790). For development
without a real model: `node scripts/mock-model.mjs` (port 8791), `node scripts/mock-hive.mjs`
(port 8792) and `OPENCORES_HOME=/tmp/opencores-dev npm run dev`.

Layout: `app/` pages and API routes, `components/` UI, `lib/server/` database, model client, agent
loop, tools and scheduler, `lib/i18n/` the 15 locale files, `bin/opencores` the CLI, `install.sh`
the installer, `scripts/` helpers, mocks and tests, `learn/` the Python learning engine, `hive/` the
peer-to-peer daemon, `packs/` knowledge packs.

## Licence

OpenCores is licensed under the [Apache License 2.0](LICENSE); see also [NOTICE](NOTICE). The Core
models are released under Apache 2.0 as well. Third-party software and content keep their own
licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
