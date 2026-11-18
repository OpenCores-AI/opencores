// libp2p node construction and the wire protocols.
//
//   /opencores/ask/2.0.0     submit a job, get an immediate ack or a refusal
//   /opencores/result/1.0.0  deliver / fetch the answer, hand over the receipt
//   /opencores/peers/1.0.0   "who else are you connected to" (peer exchange)
//   /opencores/signed/1.0.0  maintainer-signed documents (blocklist, release)
//   /opencores/social/1.0.0  friends, messages, buzz (see social.mjs)
//   /opencores/learn/1.0.0   shared learning: adapter offers, chunks, device pairing (see learnshare.mjs)
//
// Every message is a varint length prefix followed by UTF-8 JSON.
// Written against libp2p 3.x: handlers receive (stream, connection) and streams
// are read and written through lpStream from @libp2p/utils.
import { noise } from '@chainsafe/libp2p-noise'
import { yamux } from '@chainsafe/libp2p-yamux'
import { autoNAT } from '@libp2p/autonat'
import { circuitRelayServer, circuitRelayTransport } from '@libp2p/circuit-relay-v2'
import { dcutr } from '@libp2p/dcutr'
import { identify, identifyPush } from '@libp2p/identify'
import { mdns } from '@libp2p/mdns'
import { ping } from '@libp2p/ping'
import { tcp } from '@libp2p/tcp'
import { uPnPNAT } from '@libp2p/upnp-nat'
import { lpStream } from '@libp2p/utils'
import { webSockets } from '@libp2p/websockets'
import { multiaddr } from '@multiformats/multiaddr'
import { createLibp2p } from 'libp2p'

export const ASK_PROTOCOL = '/opencores/ask/2.0.0'
export const RESULT_PROTOCOL = '/opencores/result/1.0.0'
export const PEERS_PROTOCOL = '/opencores/peers/1.0.0'
export const SIGNED_PROTOCOL = '/opencores/signed/1.0.0'
export const SOCIAL_PROTOCOL = '/opencores/social/1.0.0'
export const LEARN_PROTOCOL = '/opencores/learn/1.0.0'
// Served by the bootstrap/origin server only: "which public IP do I come from, and can you
// open a TCP connection to this port on it?" (opencores-bootstrap/src/server.mjs).
export const REACH_PROTOCOL = '/opencores/reach/1.0.0'

export const MAX_PROMPT_CHARS = 8000
export const MAX_TOKENS_CAP = 1024
export const DEFAULT_MAX_TOKENS = 512
export const MAX_REQUEST_BYTES = 64 * 1024 // 8k chars is at most 32 KB of UTF-8
export const MAX_RESPONSE_BYTES = 256 * 1024
export const MAX_PEERS_BYTES = 64 * 1024
export const MAX_EXCHANGED_PEERS = 30
export const MAX_ADDRS_PER_PEER = 12
const MAX_DIRECT_ADDRS = 6
const MAX_CIRCUIT_ADDRS = 6

// What a daemon offers when it is publicly reachable and serves as a relay.
export const PEER_RELAY_LIMITS = Object.freeze({ maxReservations: 32, durationMs: 10 * 60_000, dataBytes: 4 * 1024 * 1024 })

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export async function writeJson (lp, obj, signal) {
  await lp.write(encoder.encode(JSON.stringify(obj)), { signal })
}

export async function readJson (lp, signal) {
  const buf = await lp.read({ signal })
  return JSON.parse(decoder.decode(buf.subarray()))
}

const PRIVATE_ADDR = /^\/ip4\/(127\.|10\.|192\.168\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/

/** True for a direct (not relayed) IPv4/DNS address that is not private or loopback. */
export function isPublicAddr (s) {
  s = String(s)
  if (s.includes('/p2p-circuit')) return false
  if (s.startsWith('/dns')) return true
  return s.startsWith('/ip4/') && !PRIVATE_ADDR.test(s)
}

/**
 * Build a libp2p node.
 *   relayServer   null, or { maxReservations, durationMs, dataBytes } to act as a circuit relay
 *   relayListen   reserve slots on relays among connected peers (reachable behind NAT)
 *   refuse(id)    returns true for peer ids that must not connect at all (blocklists)
 */
export async function createNode ({
  privateKey, listenPort = 0, wsPort = 0, useMdns = false, relayListen = false, directListen = true,
  relayServer = null, announce = [], maxConnections = 100, useUpnp = false, refuse = null, start = true,
  onMdnsPeer = null
}) {
  const listen = []
  if (directListen) listen.push(`/ip4/0.0.0.0/tcp/${listenPort}`)
  if (directListen && wsPort > 0) listen.push(`/ip4/0.0.0.0/tcp/${wsPort}/ws`)
  // One entry per relay slot wanted: two relays, so losing one does not cut us off.
  if (relayListen) listen.push('/p2p-circuit', '/p2p-circuit')

  const services = {
    identify: identify(), // also learns the addresses others observe for us
    identifyPush: identifyPush(), // tells connected peers when our addresses change
    ping: ping(),
    autoNAT: autoNAT(), // are we reachable from outside?
    dcutr: dcutr() // hole punching: upgrade a relayed connection to a direct one
  }
  if (useUpnp) services.upnp = uPnPNAT({ portMappingDescription: 'OpenCores hive' })
  if (relayServer) {
    services.relay = circuitRelayServer({
      reservations: {
        maxReservations: relayServer.maxReservations,
        applyDefaultLimit: true,
        defaultDurationLimit: relayServer.durationMs,
        defaultDataLimit: BigInt(relayServer.dataBytes)
      }
    })
  }
  const connectionGater = refuse == null
    ? undefined
    : {
        denyDialPeer: (peerId) => refuse(peerId.toString()),
        denyInboundEncryptedConnection: (peerId) => refuse(peerId.toString()),
        denyInboundRelayReservation: (peerId) => refuse(peerId.toString())
      }

  return createLibp2p({
    start,
    privateKey,
    addresses: { listen, appendAnnounce: announce },
    transports: [tcp(), webSockets(), circuitRelayTransport()],
    connectionEncrypters: [noise()],
    streamMuxers: [yamux()],
    // onMdnsPeer hears the mDNS service itself: libp2p's node-wide 'peer:discovery' event also fires
    // for peers found any other way, so it cannot tell who is on the local network.
    peerDiscovery: useMdns
      ? [(components) => {
          const service = mdns()(components)
          if (onMdnsPeer) service.addEventListener('peer', (evt) => onMdnsPeer(evt.detail))
          return service
        }]
      : [],
    connectionManager: { maxConnections },
    ...(connectionGater ? { connectionGater } : {}),
    services
  })
}

/** One request, one JSON reply, on a fresh stream of `protocol`. Throws on transport errors. */
export async function request (node, peerId, protocol, message, signal, maxBytes = MAX_RESPONSE_BYTES) {
  const stream = await node.dialProtocol(peerId, protocol, { signal, runOnLimitedConnection: true })
  try {
    const lp = lpStream(stream, { maxDataLength: maxBytes })
    await writeJson(lp, message, signal)
    const res = await readJson(lp, signal)
    stream.close({ signal: AbortSignal.timeout(2000) }).catch(() => {})
    return res
  } catch (err) {
    stream.abort(err)
    throw err
  }
}

/**
 * Register a one-request/one-reply handler. `fn(message, remotePeerIdString, connection)`
 * returns the reply object. Anything that throws aborts the stream.
 */
export async function serve (node, protocol, fn, { maxBytes = MAX_REQUEST_BYTES, maxInboundStreams = 16 } = {}) {
  await node.handle(protocol, async (stream, connection) => {
    try {
      const lp = lpStream(stream, { maxDataLength: maxBytes })
      const msg = await readJson(lp, AbortSignal.timeout(10_000))
      const reply = await fn(msg, connection.remotePeer.toString(), connection)
      await writeJson(lp, reply ?? {}, AbortSignal.timeout(10_000))
      await stream.close({ signal: AbortSignal.timeout(5_000) })
    } catch (err) {
      stream.abort(err)
    }
  }, { maxInboundStreams, runOnLimitedConnection: true })
}

/** Submit a job. Returns the ack `{id, accepted:true}` or a refusal `{id, error}`. */
export function askPeer (node, peerId, req, signal) {
  return request(node, peerId, ASK_PROTOCOL, req, signal, 4096)
}

/** Ask the responder for the answer of a job. `{id, status:'pending'}` while it is not ready. */
export function fetchResult (node, peerId, id, signal) {
  return request(node, peerId, RESULT_PROTOCOL, { type: 'fetch', id }, signal)
}

function addrStrings (peerIdStr, addresses) {
  const out = []
  for (const a of addresses) {
    let s = a.multiaddr.toString()
    if (!s.endsWith(`/p2p/${peerIdStr}`)) s += `/p2p/${peerIdStr}`
    if (!out.includes(s)) out.push(s)
  }
  // Public addresses first, relayed ones last, so the cap keeps the useful ones.
  const rank = (s) => (s.includes('/p2p-circuit') ? 2 : isPublicAddr(s) ? 0 : 1)
  out.sort((x, y) => rank(x) - rank(y))
  return out.slice(0, MAX_DIRECT_ADDRS)
}

/** Addresses a connected peer announced about itself (identify), as strings. */
export async function knownAddrs (node, peerId) {
  try {
    const peer = await node.peerStore.get(peerId)
    return addrStrings(peerId.toString(), peer.addresses)
  } catch {
    return []
  }
}

/** This node's own direct addresses with /p2p/<id>, public ones first. */
export function ownDirectAddrs (node) {
  const self = node.peerId.toString()
  const own = node.getMultiaddrs().map(String).filter((s) => !s.includes('/p2p-circuit'))
    .map((s) => (s.endsWith(`/p2p/${self}`) ? s : `${s}/p2p/${self}`))
  own.sort((x, y) => Number(!isPublicAddr(x)) - Number(!isPublicAddr(y)))
  return own
}

/**
 * If this node is a relay and `peerId` holds a reservation on it, the addresses
 * through which that peer can be reached via this node.
 */
export function circuitAddrs (node, peerId) {
  if (!node.services.relay?.reservations?.has(peerId)) return []
  return ownDirectAddrs(node).slice(0, MAX_CIRCUIT_ADDRS).map((s) => `${s}/p2p-circuit/p2p/${peerId.toString()}`)
}

/** Answer peer-exchange requests with the peers this node is connected to. */
export async function registerPeerExchange (node, skip = () => false) {
  await serve(node, PEERS_PROTOCOL, async (_msg, asker) => {
    const entries = []
    for (const peerId of node.getPeers()) {
      const id = peerId.toString()
      if (id === asker || skip(id)) continue
      const addrs = await knownAddrs(node, peerId)
      for (const s of circuitAddrs(node, peerId)) if (!addrs.includes(s)) addrs.push(s)
      if (addrs.length > 0) entries.push({ id, addrs: addrs.slice(0, MAX_ADDRS_PER_PEER), reachable: addrs.some(isPublicAddr), tie: Math.random() })
    }
    // Peers with a public address first: they can relay and be dialed by anyone.
    entries.sort((a, b) => Number(b.reachable) - Number(a.reachable) || a.tie - b.tie)
    return { peers: entries.slice(0, MAX_EXCHANGED_PEERS).map(({ id, addrs }) => ({ id, addrs })) }
  }, { maxBytes: 1024 })
}

/** Ask a peer who it is connected to. Returns [] on any failure or junk. */
export async function fetchPeers (node, peerId) {
  try {
    const res = await request(node, peerId, PEERS_PROTOCOL, {}, AbortSignal.timeout(8000), MAX_PEERS_BYTES)
    const out = []
    for (const p of Array.isArray(res?.peers) ? res.peers.slice(0, MAX_EXCHANGED_PEERS) : []) {
      if (typeof p?.id !== 'string' || !Array.isArray(p.addrs)) continue
      const addrs = []
      for (const s of p.addrs.slice(0, MAX_ADDRS_PER_PEER)) {
        // Only keep addresses that parse and that name the peer they claim to be for.
        if (typeof s !== 'string' || s.length > 300 || !s.endsWith(`/p2p/${p.id}`)) continue
        try { addrs.push(multiaddr(s)) } catch {}
      }
      if (addrs.length > 0) out.push({ id: p.id, addrs })
    }
    return out
  } catch {
    return []
  }
}
