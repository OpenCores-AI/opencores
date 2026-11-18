# Learning packs

One folder per model, named after the model file without its quantisation suffix
(`Core-1-mini-Q4_K_M.gguf` -> `Core-1-mini/`). A pack holds the fixed gate suite, the health set, the
replay set and the base model's config, with a manifest of their SHA-256 hashes (format in `../suite.py`).
At every start the app runs `python3 -m learn pack auto`, which installs the pack matching the configured
model into `~/.opencores/learn/pack/` (read-only) or reports that there is none.

`placeholder/` is synthetic (simple multiplication, lowercase sentences, `add_<n>` tests). It exists so the
whole cycle can run in tests and UI development with the mock engine. It cannot judge a real model, and the
engine refuses to run a real backend with it.

## Core-1 mini and Core-1: `build_core1.py`

The real packs are built from the round-3 task bank by `build_core1.py` (see its docstring):

- **coding**: bank tasks whose base-4B sampled pass rate (4 samples) is in [0.25, 0.75] (frontier, chosen by
  another model's rate, never by the shipped model's greedy result), at least 300 in the suite, COMPLETE-style
  prompts with the task's stub, scored by the bank tests;
- **test_writing**: other bank tasks, the reference plus 3-4 mutants (`sandbox.mutants`) that fail the bank
  tests, checked in the sandbox at build time, at least 150 in the suite;
- **math** and **instruction**: generated on each machine (`../generators.py`, manifest section `generated`:
  400 items each from a per-device secret, plus a separate held-back stream of 300 per area);
- **held back**: 20% of the coding and test-writing items go to `heldback.jsonl`, never used for an adoption
  decision (`learn heldback` only);
- **health**: 8 easy hand-written items, 2 per area.

A bank row that names a public benchmark is refused, and an item whose function is defined in a replay row is
dropped. `provisional_core1_mini.py` built the earlier provisional pack and is kept for reference.

```sh
python3 learn/pack/build_core1.py --bank bank_code.jsonl --replay replay_4b.jsonl --hf-config hf-config-mini \
  --model Core-1-mini --size-b 4 --out /tmp/core1-mini-src      # prints the `pack build` command below
python3 -m learn pack build learn/pack/Core-1-mini --model Core-1-mini --size-b 4 \
  --suite /tmp/core1-mini-src/suite.jsonl --health /tmp/core1-mini-src/health.jsonl \
  --replay /tmp/core1-mini-src/replay.jsonl --heldback /tmp/core1-mini-src/heldback.jsonl \
  --generated /tmp/core1-mini-src/generated.json --hf-config /tmp/core1-mini-src/hf-config --min-per-area 150
```
Core-1 (9B): the same with `--replay replay_9b.jsonl --hf-config hf-config-9b --model Core-1 --size-b 9`.

What the gate can detect with these sizes (80% power, `learn/gate.py`; target area at one-sided alpha 0.05,
other areas regression checks at 0.20): with q = 0.07-0.10 of answers changing, 300 coding items detect a gain of
about 3.8-4.5 points; 400 generated maths or instruction items detect a drop of about 2.2-2.7 points, 150
test-writing items a drop of about 3.6-4.3 points.

## Building and installing a real pack

From the app folder (`opencores-app/`):

```sh
python3 -m learn pack build learn/pack/Core-1-mini \
  --model Core-1-mini --size-b 4 \
  --suite suite.jsonl --health health.jsonl --replay replay.jsonl \
  --hf-config <folder with config.json and tokenizer files> --min-per-area 40
# validate in a throwaway home: hashes, formats, then every reference solution against its tests
T=$(mktemp -d) && OPENCORES_HOME=$T python3 -m learn pack install learn/pack/Core-1-mini \
  && OPENCORES_HOME=$T python3 -m learn suite check; chmod -R u+w "$T"; rm -rf "$T"
```

`--heldback <file>` adds held-back items and `--generated <json or file>` the manifest's `generated` section
(areas generated on the machine count towards `--min-per-area`). `pack build` refuses the pack, listing every
problem, when an item is malformed, an area has fewer items than `--min-per-area`, the `generated` section
names an unknown generator, an instruction id is not supported, a test-writing item has fewer than three buggy
versions, or the health set and the suite share ids. `suite check` runs every `reference` solution against
its tests in the sandbox, checks that test-writing buggy versions fail the hidden tests when the item has them,
and checks this machine's generated items (formats; every instruction item has a response its checkers accept). On a user's machine the pack is installed by `python3 -m learn pack auto` (run by
the app at start) or explicitly with `python3 -m learn pack install learn/pack/Core-1-mini`.
