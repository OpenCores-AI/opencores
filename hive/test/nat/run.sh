#!/usr/bin/env bash
# NAT lab for the hive: two home networks behind real NAT (iptables MASQUERADE)
# and a bootstrap/relay server on a simulated internet, built from Linux
# network namespaces. THIS SCRIPT HAS NOT BEEN RUN: it was written on macOS,
# where namespaces do not exist. Run it on a Linux VM and read it first.
#
#   sudo ./run.sh cone        # endpoint-independent mapping: hole punching can work
#   sudo ./run.sh symmetric   # a new random port per destination: expect "relay"
#   sudo ./run.sh clean       # remove everything the script created
#
# Needs: root, iproute2, iptables, curl, Node 22, `npm ci` done in hive/ and in
# opencores-bootstrap/ (set BOOTSTRAP_DIR if it is not next to opencores-app).
#
# Topology (addresses from the documentation ranges, so libp2p sees them as public):
#
#   h1 192.168.1.10 --- r1 [NAT] 198.51.100.11 ---+
#                                                 +--- bridge "ocnet" --- srv 198.51.100.1 (bootstrap/relay)
#   h2 192.168.2.10 --- r2 [NAT] 198.51.100.12 ---+
#
# What to look for in the output:
#   - both daemons report one peer (they found each other through the server);
#   - "path" in /peers: "relay" at first; "punched" if DCUtR managed a direct
#     connection (cone), "relay" if it did not (symmetric);
#   - the ask from h1 is answered by h2 in both cases.
# If 198.51.100.0/24 turns out to be treated as non-routable by libp2p's address
# checks, AutoNAT and DCUtR will do nothing and both modes will show "relay":
# that would be a limit of this lab, not a verdict on real networks.
set -euo pipefail

MODE="${1:-cone}"
HERE="$(cd "$(dirname "$0")" && pwd)"
HIVE_DIR="$(cd "$HERE/../.." && pwd)"
BOOTSTRAP_DIR="${BOOTSTRAP_DIR:-$(cd "$HIVE_DIR/../.." && pwd)/opencores-bootstrap}"
WORK="${WORK:-/tmp/opencores-nat-lab}"
NS=(ocsrv ocr1 ocr2 och1 och2)

clean() {
  [ -d "$WORK" ] && for f in "$WORK"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; done
  for n in "${NS[@]}"; do ip netns del "$n" 2>/dev/null || true; done
  ip link del ocnet 2>/dev/null || true
  rm -rf "$WORK"
}

[ "$(id -u)" = 0 ] || { echo "run as root" >&2; exit 1; }
[ "$(uname -s)" = Linux ] || { echo "Linux only" >&2; exit 1; }
if [ "$MODE" = clean ]; then clean; echo cleaned; exit 0; fi
[ "$MODE" = cone ] || [ "$MODE" = symmetric ] || { echo "usage: $0 cone|symmetric|clean" >&2; exit 2; }
[ -d "$HIVE_DIR/node_modules" ] && [ -d "$BOOTSTRAP_DIR/node_modules" ] || { echo "run npm ci in $HIVE_DIR and $BOOTSTRAP_DIR first" >&2; exit 1; }

clean
trap clean EXIT
mkdir -p "$WORK"

# The simulated internet.
ip link add ocnet type bridge
ip link set ocnet up
for n in "${NS[@]}"; do ip netns add "$n"; ip -n "$n" link set lo up; done

wan() { # namespace, address: plug a namespace into the internet bridge
  ip link add "w-$1" type veth peer name wan netns "$1"
  ip link set "w-$1" master ocnet up
  ip -n "$1" addr add "$2/24" dev wan
  ip -n "$1" link set wan up
}
wan ocsrv 198.51.100.1
wan ocr1 198.51.100.11
wan ocr2 198.51.100.12

lan() { # router ns, host ns, subnet prefix: a home network behind NAT
  ip -n "$1" link add lan type veth peer name eth0 netns "$2"
  ip -n "$1" addr add "$3.1/24" dev lan
  ip -n "$1" link set lan up
  ip -n "$2" addr add "$3.10/24" dev eth0
  ip -n "$2" link set eth0 up
  ip -n "$2" route add default via "$3.1"
  ip netns exec "$1" sysctl -qw net.ipv4.ip_forward=1
  if [ "$MODE" = symmetric ]; then
    # A fresh random source port for every connection: mappings differ per destination.
    ip netns exec "$1" iptables -t nat -A POSTROUTING -o wan -j MASQUERADE --random-fully
  else
    ip netns exec "$1" iptables -t nat -A POSTROUTING -o wan -j MASQUERADE
  fi
  # A home router: nothing gets in unless it belongs to a connection opened from inside.
  ip netns exec "$1" iptables -A FORWARD -i wan -o lan -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  ip netns exec "$1" iptables -A FORWARD -i wan -o lan -j DROP
}
lan ocr1 och1 192.168.1
lan ocr2 och2 192.168.2

echo "== bootstrap/relay server on 198.51.100.1"
ip netns exec ocsrv env KEY_FILE="$WORK/srv.key" HEALTH_PORT=8080 ANNOUNCE=/ip4/198.51.100.1/tcp/4001 \
  node "$BOOTSTRAP_DIR/src/server.mjs" >"$WORK/srv.log" 2>&1 &
echo $! >"$WORK/srv.pid"
for _ in $(seq 1 30); do ip netns exec ocsrv curl -fsS http://127.0.0.1:8080/healthz >/dev/null 2>&1 && break; sleep 0.5; done
BOOT="$(ip netns exec ocsrv curl -fsS http://127.0.0.1:8080/healthz | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.parse(s).multiaddrs[0]))')"
echo "   $BOOT"

daemon() { # host ns, name
  local home="$WORK/$2"
  mkdir -p "$home"
  cat >"$home/config.json" <<JSON
{ "modelBaseUrl": "http://127.0.0.1:8791/v1",
  "telemetry": { "benchmark": false },
  "hive": { "bootstrap": ["$BOOT"], "mdns": false, "upnp": false, "idleLoadCheck": false, "spotCheckRate": 0 } }
JSON
  ip netns exec "$1" node "$HERE/mock-model.mjs" 8791 "$2" >"$home/model.log" 2>&1 &
  echo $! >"$WORK/$2-model.pid"
  ip netns exec "$1" env OPENCORES_HOME="$home" node "$HIVE_DIR/src/daemon.mjs" >"$home/hive.log" 2>&1 &
  echo $! >"$WORK/$2.pid"
}
daemon och1 h1
daemon och2 h2

api() { ip netns exec "$1" curl -fsS "http://127.0.0.1:8792$2" "${@:3}"; }
# field EXPR: read JSON on stdin as `o`, print EXPR as JSON
field() { node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const o=JSON.parse(s);console.log(JSON.stringify(eval(process.argv[1])))})' "$1"; }

echo "== waiting for the two daemons to find each other (up to 90 s)"
for _ in $(seq 1 90); do
  [ "$(api och1 /status 2>/dev/null | field o.peers 2>/dev/null)" = 1 ] && [ "$(api och2 /status 2>/dev/null | field o.peers 2>/dev/null)" = 1 ] && break
  sleep 1
done
echo "h1 status: $(api och1 /status | field o.path) reachable=$(api och1 /status | field o.reachable) peers=$(api och1 /status | field o.peers)"
echo "h2 status: $(api och2 /status | field o.path) reachable=$(api och2 /status | field o.reachable) peers=$(api och2 /status | field o.peers)"

echo "== waiting 20 s for hole punching (DCUtR) to try"
sleep 20
H2="$(api och2 /status | field o.peerId | tr -d '"')"
echo "h1 -> h2 path: $(api och1 /peers | field "o.find(p=>p.peerId==='$H2')?.path")   (mode: $MODE)"

echo "== ask from h1, answered by h2"
JOB="$(api och1 /ask -X POST -H 'content-type: application/json' -d "{\"prompt\":\"hello across two NATs\",\"to\":[\"$H2\"]}" | field o.id | tr -d '"')"
for _ in $(seq 1 30); do
  [ "$(api och1 "/jobs/$JOB" | field o.status)" != '"pending"' ] && break
  sleep 1
done
api och1 "/jobs/$JOB" | field 'o.answers.map(a=>({valid:a.valid,path:a.path,ms:a.ms,text:a.text}))'
echo "== server: $(ip netns exec ocsrv curl -fsS http://127.0.0.1:8080/healthz | field '({peers:o.peers,reachablePeers:o.reachablePeers,reservations:o.reservations})')"
echo "logs are in $WORK until the script exits; press Enter to clean up"
read -r _
