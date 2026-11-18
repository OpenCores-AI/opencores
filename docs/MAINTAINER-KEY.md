# The maintainer key

One Ed25519 key signs everything the OpenCores project publishes to the whole network:

- adapters shared with everyone ("Receive from the OpenCores project", learn/SHARED-LEARNING.md);
- the list of withdrawn adapters (revocations);
- the network blocklist and the release manifests (opencores-bootstrap/deploy/README.md).

Every app checks these signatures against one public key built into the code, `MAINTAINER_PUBLIC_KEY`.
Whoever holds the private key can make every OpenCores computer accept an adapter for testing, ban any
node, and announce any release. It is the most valuable secret of the project.

The private key must never pass through a chat with an AI assistant, a log, a cloud machine, a repository,
a password manager synced to someone else's servers you do not control, or an email. Only the public key
(a short base64 text) is ever shared.

## 1. Generate it (once, on a machine you control)

Use your own computer, ideally offline (Wi-Fi off) while you do this. In a copy of the app:

```
opencores learn maintainer keygen --out /path/to/usb/opencores-maintainer.key
```

(Without the CLI on PATH: `node hive/bin/maintainer.mjs keygen --out ...` from the app folder.)

- The private key is written to that file with permissions 600. It is **not** printed.
- The command refuses to overwrite an existing file.
- It prints two lines you keep: `public key: <44 characters>` and `fingerprint: SHA256:xxxx:...`.

To see the public key of an existing key file later: `opencores learn maintainer pubkey --key <file>`.

## 2. Back it up offline: two copies, two places

1. An **encrypted USB drive** (for example a macOS encrypted APFS volume, or VeraCrypt) holding the key
   file. Keep it somewhere safe at home.
2. A **second copy somewhere else**: a second encrypted drive, or a paper copy in a safe or a bank box.
   For paper: `base64 -i opencores-maintainer.key` prints about 120 characters; print them (do not save
   the print job), write the fingerprint next to them, and test that you can restore it:
   `base64 -d -i typed.txt -o restored.key && opencores learn maintainer pubkey --key restored.key`
   must show the same fingerprint. Then delete `typed.txt` and `restored.key`.

Delete any other copy (for example in Downloads). Write down where the two copies are.

## 3. Put the public key in the app (the only change in code)

- `opencores-app/hive/src/constants.mjs`: `export const MAINTAINER_PUBLIC_KEY = '<public key>'`
  (the line under the `TODO(owner)` comment). The learning engine reads the same line
  (`learn/share.py`, `maintainer_public_key()`).
- `opencores-bootstrap/src/constants.mjs`: the same value, or on the origin VM add
  `MAINTAINER_PUBLIC_KEY=<public key>` to `/etc/opencores-bootstrap.env` and
  `sudo systemctl restart opencores-bootstrap`. Only the public key goes to the server.

Release the app. Until then the network accepts no project-signed document at all, which is the safe
default.

## 4. Sign a release adapter (project-wide shared learning)

1. On the machine that produced the adapter: `opencores learn share sync` exports it; the daemon writes
   the offer next to it as `envelope.json` (in `~/.opencores/learn/share/outbox/<id>/`).
2. Copy **only** `envelope.json` (and, if you want the file check, the adapter file) to your own machine.
3. Sign there:
   ```
   opencores learn maintainer sign --key /path/to/usb/opencores-maintainer.key /path/to/bundle-folder
   ```
   It checks the offer, checks that the adapter file matches the hashes in it when the file is present,
   adds the maintainer signature (the trainer's own signature stays) and rewrites `envelope.json`.
4. Check: `opencores learn maintainer verify --pub <public key> /path/to/bundle-folder` prints `OK`.
5. Copy `envelope.json` back into the outbox folder. The daemon notices the change and offers the adapter to
   every computer that has "Receive from the OpenCores project" on. Each of them still tests it on its own
   model before using it.

Releases and blocklists are signed with the same key file by the tools in `opencores-bootstrap/bin`
(`sign-release.mjs`, `sign-blocklist.mjs`); see `opencores-bootstrap/deploy/README.md`.

## 5. Withdraw an adapter

```
opencores learn maintainer revoke --key <key file> --from <previous revocations.json> \
  --adapter <sha256 of the adapter file> [--trainer <peer id>] --out revocations.json
```

The list is cumulative (`--from` keeps the earlier entries). Copy `revocations.json` to the origin VM as
`/var/lib/opencores-bootstrap/revocations.json` (readable by the service user) and run
`sudo systemctl kill -s HUP opencores-bootstrap`. The origin serves it and every daemon passes it on;
computers that used the adapter go back to their previous version.

## 6. If the key leaks or is lost

There is no remote revocation of the key itself: it is built into the code. So:

1. **Leaked** (or you are not sure): generate a new key (step 1, new file), put its public key in both
   `constants.mjs` files, and publish a new release at once. Announce in the project's channels that only
   versions from that release on are trustworthy, and give the new fingerprint. Until users update, the old
   key still works for an attacker: they could ban nodes, push an adapter to everyone who receives from the
   project (each computer still tests it, but the test is not a guarantee), or announce a fake release
   (computers never install by themselves, and the installer only installs a tag whose commit matches the
   signed one). Consider asking users to switch "Receive from the OpenCores project" off until they update.
2. **Lost** (no copy left, nobody else has it): same as above, without the urgency.
3. After rotating, sign a fresh blocklist and revocation list with the new key so the network has current
   documents under it.

## 7. What users see

- Today (no key set): nothing. The "Receive from the OpenCores project" switch exists, but no project
  version can arrive, and no blocklist or release notice is ever accepted.
- With the key: an adapter signed by the project shows as coming from "the OpenCores project"; it is
  downloaded only by computers that turned that source on, and then tested on the computer's own model
  like any other version before it is used. Release notices show in the app, and the update installs only
  when the user agrees and only if the release tag points at the signed commit.
- The key's fingerprint is what you publish so that anyone can check a document came from the project.

## The five lines

1. `opencores learn maintainer keygen --out <encrypted USB>/opencores-maintainer.key` on your own offline computer.
2. Back it up: second encrypted drive or printed base64 in a safe; check the fingerprint after restoring.
3. Paste the printed public key into `MAINTAINER_PUBLIC_KEY` in `opencores-app/hive/src/constants.mjs` and `opencores-bootstrap/src/constants.mjs`, release.
4. Sign: copy `envelope.json` to your computer, `opencores learn maintainer sign --key <file> <folder>`, `verify`, copy it back.
5. Leak: new key, new release at once, publish the new fingerprint; withdraw adapters with `maintainer revoke`.
