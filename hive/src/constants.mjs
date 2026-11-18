// Every network-wide default that the maintainer has to fill in lives here and
// nowhere else. DEFAULT_BOOTSTRAP and DEFAULT_REGISTRY_URL point at the origin node
// deployed on 2026-11-16 (opencores-bootstrap/deploy/GCP-DEPLOYED.md); the maintainer
// key is still empty (docs/MAINTAINER-KEY.md).

// Public bootstrap/relay servers every daemon dials when config.json has no
// `hive.bootstrap` array. Use the multiaddrs printed by the opencores-bootstrap
// server, with its public IP and peer id, for example
//   '/ip4/203.0.113.7/tcp/4001/p2p/12D3KooW...'
// A non-empty `hive.bootstrap` array in config.json replaces this list; an empty one
// means this list (the app writes [] as a placeholder); `hive.defaultBootstrap: false`
// means no bootstrap server at all (src/config.mjs).
// The origin's TCP address first, then its WebSockets address (same peer id: a daemon
// connected over one does not dial the other). When DNS names exist, add
// '/dns4/origin.<domain>/tcp/443/wss/p2p/<same id>' (port 443 passes most firewalls).
export const DEFAULT_BOOTSTRAP = Object.freeze([
  '/ip4/35.209.242.47/tcp/4001/p2p/12D3KooWNEd3Y7sGzR8oxtAb7Bn5qicoEZH2kHAPrHc4nfVL4VM4',
  '/ip4/35.209.242.47/tcp/4002/ws/p2p/12D3KooWNEd3Y7sGzR8oxtAb7Bn5qicoEZH2kHAPrHc4nfVL4VM4'
])

// Maintainer public key: base64 of the raw 32-byte Ed25519 public key printed by
// `node bin/maintainer-keygen.mjs` in opencores-bootstrap. It verifies the
// network-wide blocklist and the release manifest. While it is empty, every
// blocklist and every release manifest is ignored.
// Tests and development can override it with env OPENCORES_MAINTAINER_PUBKEY.
// TODO(owner): paste the public key printed by `opencores learn maintainer keygen`
// (docs/MAINTAINER-KEY.md). Never a test key, never the private key.
export const MAINTAINER_PUBLIC_KEY = ''

// Telemetry registry base URL (heartbeats go to <url>/v1/heartbeat). Empty means
// no heartbeat is ever sent. A non-empty `telemetry.registryUrl` in config.json overrides
// it; `telemetry.defaultRegistry: false` turns it off (telemetry.enabled: false opts out).
// The explorer on the origin VM, HTTPS with a Let's Encrypt certificate for the IP
// itself (renewed by Caddy every few days). Switch to https://explorer.<domain> once
// the DNS name exists; the IP keeps working for daemons that still use it.
export const DEFAULT_REGISTRY_URL = 'https://35.209.242.47'

export function maintainerPublicKey () {
  return process.env.OPENCORES_MAINTAINER_PUBKEY || MAINTAINER_PUBLIC_KEY
}
