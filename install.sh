#!/usr/bin/env bash
# OpenCores installer for macOS and Linux. Runs as your user: no sudo, nothing started as root.
set -eu

# Where the models come from: the repositories and file names are in lib/models.json, the one
# place that names them (read through scripts/models.mjs). Defaults: Core-1-mini-Q5_K_M.gguf below
# 16 GiB of memory, Core-1-Q6_K.gguf from 16 GiB. OPENCORES_MODEL_FILE=<file> chooses another
# listed file (`node scripts/models.mjs files`). The repositories are under the Hugging Face
# namespace in lib/models.json ("namespace"); OPENCORES_HF_NAMESPACE overrides it. To use another
# source, set OPENCORES_MODEL_URL (a download URL) or OPENCORES_MODEL_PATH (a file already on disk).
LLAMA_REPO="ggml-org/llama.cpp"
# Offline maps: the go-pmtiles command line tool (cuts map areas out of a planet build) and
# the fonts and sprites of the Protomaps basemap, so the map never loads them from the network.
PMTILES_REPO="protomaps/go-pmtiles"
MAP_ASSETS_URL="https://github.com/protomaps/basemaps-assets/archive/refs/heads/main.tar.gz"

ROOT="$(cd "$(dirname "$0")" && pwd)"
OC_HOME="${OPENCORES_HOME:-$HOME/.opencores}"
BIN_DIR="${OPENCORES_BIN_DIR:-$HOME/.local/bin}"

say() { printf '%s\n' "$*"; }
# A message in the interface language (lib/i18n/locales, key install.*), read by scripts/msg.mjs
# once Node.js is available. Before that, or if it fails, the English text given here is printed.
#   tmsg <key> <english text with %s> [value ...]
tmsg() {
  key="$1"
  en="$2"
  shift 2
  if command -v node >/dev/null 2>&1 && out="$(node "$ROOT/scripts/msg.mjs" "$key" "$@" 2>/dev/null)" && [ -n "$out" ] && [ "$out" != "$key" ]; then
    printf '%s\n' "$out"
  else
    # shellcheck disable=SC2059
    printf "$en\n" "$@"
  fi
}
fail() {
  printf '%s\n' "$*" >&2
  exit 1
}
# fail_msg <key> <english text> [value ...]: "Error: <message>" in the interface language.
fail_msg() {
  fail "$(tmsg install.error "Error: %s" "$(tmsg "$@")")"
}

if [ "$(id -u)" -eq 0 ]; then
  fail_msg install.noRoot "Do not run this installer as root or with sudo. Run it as your normal user."
fi

# --- Platform -----------------------------------------------------------------
OS="$(uname -s)"
ARCH="$(uname -m)"
case "$OS" in
  Darwin | Linux) ;;
  *) fail_msg install.unsupportedOs "Unsupported system: %s. OpenCores runs on macOS and Linux." "$OS" ;;
esac
case "$ARCH" in
  x86_64 | amd64) ARCH="x64" ;;
  arm64 | aarch64) ARCH="arm64" ;;
  *) fail_msg install.unsupportedArch "Unsupported architecture: %s." "$ARCH" ;;
esac

# --- Requirements -------------------------------------------------------------
command -v git >/dev/null 2>&1 || fail_msg install.needGit "git is required. Install it and run this script again."
command -v curl >/dev/null 2>&1 || fail_msg install.needCurl "curl is required. Install it and run this script again."

# Node.js 20 or newer. When it is missing or too old (Ubuntu 24.04 ships 18, and a server image none at
# all), a private copy of the current Node.js 22 release is installed for this user into
# $OC_HOME/node, checked against the SHA-256 list published next to it. No sudo, nothing system-wide;
# bin/opencores puts it on its PATH. OPENCORES_SKIP_NODE=1 stops with a message instead.
NODE_DIR="$OC_HOME/node"
if [ -x "$NODE_DIR/bin/node" ]; then PATH="$NODE_DIR/bin:$PATH"; export PATH; fi
node_ok() {
  command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 &&
    [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 20 ]
}
sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}
install_node() {
  case "$OS-$ARCH" in
    Linux-x64) node_plat="linux-x64" ;;
    Linux-arm64) node_plat="linux-arm64" ;;
    Darwin-x64) node_plat="darwin-x64" ;;
    Darwin-arm64) node_plat="darwin-arm64" ;;
  esac
  base="https://nodejs.org/dist/latest-v22.x"
  tmp="$(mktemp -d)"
  curl -fsSL --retry 3 -o "$tmp/SHASUMS256.txt" "$base/SHASUMS256.txt" || {
    rm -rf "$tmp"
    return 1
  }
  line="$(grep -E " node-v[0-9.]+-$node_plat\.tar\.gz\$" "$tmp/SHASUMS256.txt" | head -n 1)"
  file="${line##* }"
  sum="${line%% *}"
  [ -n "$file" ] || {
    rm -rf "$tmp"
    return 1
  }
  tmsg install.nodeDownloading "Downloading Node.js (%s) into %s ..." "$file" "$NODE_DIR"
  curl -fL --retry 3 -o "$tmp/$file" "$base/$file" || {
    rm -rf "$tmp"
    return 1
  }
  if [ "$(sha256_of "$tmp/$file")" != "$sum" ]; then
    rm -rf "$tmp"
    tmsg install.nodeChecksum "The Node.js download does not match its published SHA-256."
    return 1
  fi
  mkdir -p "$tmp/out"
  tar -xzf "$tmp/$file" -C "$tmp/out" --strip-components 1
  rm -rf "$NODE_DIR"
  mkdir -p "$OC_HOME"
  mv "$tmp/out" "$NODE_DIR"
  rm -rf "$tmp"
  PATH="$NODE_DIR/bin:$PATH"
  export PATH
}
if ! node_ok; then
  if [ "${OPENCORES_SKIP_NODE:-0}" = "1" ]; then
    fail_msg install.nodeRequiredUrl "Node.js 20 or newer is required. Get it from https://nodejs.org"
  fi
  if command -v node >/dev/null 2>&1; then
    tmsg install.nodeOld "Node.js %s is older than 20: installing a private copy of Node.js 22 for OpenCores." "$(node -v)"
  else
    tmsg install.nodeMissing "Node.js is not installed: installing a private copy of Node.js 22 for OpenCores (about 55 MB download)."
  fi
  mkdir -p "$OC_HOME"
  install_node || fail_msg install.nodeFailed "Node.js could not be installed automatically. Install Node.js 20 or newer from https://nodejs.org and run this script again."
  node_ok || fail_msg install.nodeRequired "Node.js 20 or newer is required."
fi

# --- Language -----------------------------------------------------------------
# The interface language, also used for the messages below. OPENCORES_LANG=<code> chooses it
# without a question (en, de, fr, es-419, pt-BR, it, ru, tr, id, hi, zh-Hans, ja, ko, ar, he).
msg() { node "$ROOT/scripts/msg.mjs" "$@"; }
LANG_CODE="${OPENCORES_LANG:-}"
if [ -n "$LANG_CODE" ] && ! node "$ROOT/scripts/msg.mjs" --valid "$LANG_CODE"; then
  OPENCORES_LANG=en tmsg install.unknownLang "Unknown OPENCORES_LANG \"%s\": using English." "$LANG_CODE"
  LANG_CODE="en"
fi
if [ -z "$LANG_CODE" ]; then
  if [ -f "$OC_HOME/config.json" ]; then
    DEFAULT_LANG="$(OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" get lang 2>/dev/null || echo en)"
  else
    DEFAULT_LANG="$(node "$ROOT/scripts/msg.mjs" --guess "${LC_ALL:-${LC_MESSAGES:-${LANG:-en}}}")"
  fi
  LANG_CODE="$DEFAULT_LANG"
  if [ -t 0 ] && [ -t 1 ]; then
    say ""
    OPENCORES_LANG="$DEFAULT_LANG" msg install.language
    node "$ROOT/scripts/msg.mjs" --languages | awk -F '\t' '{ printf "  %2d  %-8s %s\n", NR, $1, $2 }'
    printf '%s' "$(OPENCORES_LANG="$DEFAULT_LANG" msg install.languagePrompt "$DEFAULT_LANG")"
    read -r answer || answer=""
    if [ -n "$answer" ]; then
      if printf '%s' "$answer" | grep -Eq '^[0-9]+$'; then
        answer="$(node "$ROOT/scripts/msg.mjs" --languages | sed -n "${answer}p" | cut -f1)"
      fi
      if [ -n "$answer" ] && node "$ROOT/scripts/msg.mjs" --valid "$answer"; then LANG_CODE="$answer"; fi
    fi
  fi
fi
export OPENCORES_LANG="$LANG_CODE"
msg install.system "$OS $ARCH ($LANG_CODE)"

mkdir -p "$OC_HOME/bin" "$OC_HOME/models"
chmod 700 "$OC_HOME"

# --- llama.cpp ----------------------------------------------------------------
# The newest build release that has an asset matching the pattern. The repository's "latest" release
# is not always a build (in November 2026 it was "v1.0.0" holding only nightly-tag.txt), so the recent
# releases are searched instead. Prints the asset URL.
llama_asset_url() {
  curl -fsSL "https://api.github.com/repos/$LLAMA_REPO/releases?per_page=30" |
    grep -o '"browser_download_url": *"[^"]*"' | cut -d'"' -f4 |
    grep -E "$1" | head -n 1 || true
}

# Extracts a release archive (zip or tar.gz) into a new folder; prints that folder.
llama_fetch() {
  url="$1"
  tmp="$(mktemp -d)"
  case "$url" in
    *.zip)
      command -v unzip >/dev/null 2>&1 || {
        msg install.unzipNeeded >&2
        rm -rf "$tmp"
        return 1
      }
      curl -fL --retry 3 -o "$tmp/a.zip" "$url" >&2 && unzip -q "$tmp/a.zip" -d "$tmp/out" || return 1
      ;;
    *)
      mkdir -p "$tmp/out"
      curl -fL --retry 3 -o "$tmp/a.tar.gz" "$url" >&2 && tar -xzf "$tmp/a.tar.gz" -C "$tmp/out" || return 1
      ;;
  esac
  rm -f "$tmp/a.zip" "$tmp/a.tar.gz"
  printf '%s\n' "$tmp"
}

# Shared libraries the binary needs that this system lacks. A minimal Ubuntu 24.04 (cloud images,
# servers) has no libgomp.so.1, which every prebuilt llama.cpp for Linux needs: on Debian and Ubuntu
# it is taken from the distribution's own package with `apt-get download` (works without root) and
# placed next to the binary.
llama_fix_libs() {
  dir="$1"
  missing="$(LD_LIBRARY_PATH="$dir" ldd "$dir/llama-server" 2>/dev/null | awk '/not found/ { print $1 }' | sort -u)"
  [ -z "$missing" ] && return 0
  if printf '%s\n' "$missing" | grep -q '^libgomp\.so' && command -v apt-get >/dev/null 2>&1 && command -v dpkg-deb >/dev/null 2>&1; then
    msg install.libgomp
    t="$(mktemp -d)"
    if (cd "$t" && apt-get download libgomp1 >/dev/null 2>&1) && dpkg-deb -x "$t"/libgomp1_*.deb "$t/x"; then
      find "$t/x" -name 'libgomp.so*' -exec cp -P {} "$dir/" \;
    fi
    rm -rf "$t"
  fi
  missing="$(LD_LIBRARY_PATH="$dir" ldd "$dir/llama-server" 2>/dev/null | awk '/not found/ { print $1 }' | sort -u)"
  if [ -n "$missing" ]; then
    msg install.missingLibs "$(printf '%s ' $missing)"
    msg install.missingLibsHint
    return 1
  fi
}

# NVIDIA: the CUDA build plus its runtime libraries (cudart-*), chosen by the CUDA version the driver
# supports (nvidia-smi). Kept only if llama-server then lists a CUDA device; otherwise the CPU build.
llama_cuda_pattern() {
  command -v nvidia-smi >/dev/null 2>&1 || return 1
  drv="$(nvidia-smi 2>/dev/null | sed -n 's/.*CUDA Version: *\([0-9][0-9]*\)\..*/\1/p' | head -n 1)"
  [ -n "$drv" ] || return 1
  if [ "$drv" -ge 13 ]; then echo "cuda-13\.[0-9]+"; elif [ "$drv" -ge 12 ]; then echo "cuda-12\.[0-9]+"; else return 1; fi
}

install_llama_linux() {
  msg install.llamaDownloading
  url=""
  cuda=""
  if cpat="$(llama_cuda_pattern)"; then
    url="$(llama_asset_url "/llama-b[0-9]+-bin-ubuntu-$cpat-$ARCH\.(zip|tar\.gz)$")"
    if [ -n "$url" ]; then
      cuda="$(printf '%s' "$url" | sed -n 's/.*-bin-ubuntu-\(cuda-[0-9.]*\)-.*/\1/p')"
      msg install.cudaFound "$cuda"
    fi
  fi
  [ -n "$url" ] || url="$(llama_asset_url "/llama-b[0-9]+-bin-ubuntu-$ARCH\.(zip|tar\.gz)$")"
  if [ -z "$url" ]; then
    msg install.llamaNoRelease "$ARCH" "https://github.com/$LLAMA_REPO"
    return 1
  fi
  tag="$(printf '%s' "$url" | sed -n 's#.*/download/\([^/]*\)/.*#\1#p')"
  tmp="$(llama_fetch "$url")" || return 1
  server="$(find "$tmp/out" -type f -name llama-server | head -n 1)"
  if [ -z "$server" ]; then
    rm -rf "$tmp"
    msg install.llamaBadArchive
    return 1
  fi
  dir="$(dirname "$server")"
  if [ -n "$cuda" ]; then
    rt="$(llama_asset_url "/cudart-llama-$tag-bin-ubuntu-$cuda-$ARCH\.(zip|tar\.gz)$")"
    if [ -n "$rt" ] && rtmp="$(llama_fetch "$rt")"; then
      find "$rtmp/out" -name 'lib*.so*' -exec cp -P {} "$dir/" \;
      rm -rf "$rtmp"
    fi
  fi
  llama_fix_libs "$dir" || {
    rm -rf "$tmp"
    return 1
  }
  if [ -n "$cuda" ] && ! LD_LIBRARY_PATH="$dir" "$dir/llama-server" --list-devices 2>/dev/null | grep -q 'CUDA'; then
    msg install.cudaFallback
    rm -rf "$tmp"
    url="$(llama_asset_url "/llama-$tag-bin-ubuntu-$ARCH\.(zip|tar\.gz)$")"
    [ -n "$url" ] || return 1
    tmp="$(llama_fetch "$url")" || return 1
    dir="$(dirname "$(find "$tmp/out" -type f -name llama-server | head -n 1)")"
    llama_fix_libs "$dir" || {
      rm -rf "$tmp"
      return 1
    }
    cuda=""
  fi
  # Copy the binary together with the shared libraries that sit next to it, and say which build it is
  # (the learning engine fetches the matching llama.cpp converter for this build).
  cp -R "$dir"/. "$OC_HOME/bin/"
  chmod +x "$OC_HOME/bin/llama-server"
  printf '{"tag": "%s", "variant": "%s"}\n' "$tag" "${cuda:-cpu}" >"$OC_HOME/bin/llama-build.json"
  rm -rf "$tmp"
  msg install.installedIn llama-server "$OC_HOME/bin"
  LD_LIBRARY_PATH="$OC_HOME/bin" "$OC_HOME/bin/llama-server" --list-devices 2>/dev/null | sed -n 's/^ *\(CUDA[0-9]*: .*\)/  GPU: \1/p' || true
}

if [ "${OPENCORES_SKIP_LLAMA:-0}" = "1" ]; then
  msg install.skipping llama.cpp OPENCORES_SKIP_LLAMA=1
elif command -v llama-server >/dev/null 2>&1 || [ -x "$OC_HOME/bin/llama-server" ]; then
  msg install.found llama-server
elif [ "$OS" = "Darwin" ]; then
  command -v brew >/dev/null 2>&1 ||
    fail_msg install.needBrew "llama-server is missing and Homebrew is not installed. Install Homebrew (https://brew.sh) or llama.cpp, then run this script again."
  msg install.llamaBrew
  brew install llama.cpp
else
  install_llama_linux || fail_msg install.llamaFailed "llama.cpp could not be installed automatically. See the message above."
fi

# --- Offline maps ---------------------------------------------------------------
# Neither step is fatal: without them the app works, and the Map page says what is missing.
install_pmtiles() {
  case "$ARCH" in x64) pm_arch="x86_64" ;; *) pm_arch="arm64" ;; esac
  # Release assets are named go-pmtiles-<ver>_Darwin_arm64.zip, go-pmtiles_<ver>_Linux_x86_64.tar.gz, ...
  url="$(curl -fsSL "https://api.github.com/repos/$PMTILES_REPO/releases/latest" |
    grep -o '"browser_download_url": *"[^"]*"' | cut -d'"' -f4 |
    grep -E "_${OS}_${pm_arch}\.(zip|tar\.gz)$" | head -n 1 || true)"
  [ -n "$url" ] || return 1
  tmp="$(mktemp -d)"
  case "$url" in
    *.zip)
      command -v unzip >/dev/null 2>&1 || {
        rm -rf "$tmp"
        return 1
      }
      curl -fsSL --retry 3 -o "$tmp/pmtiles.zip" "$url" && unzip -q "$tmp/pmtiles.zip" -d "$tmp/out"
      ;;
    *)
      mkdir -p "$tmp/out"
      curl -fsSL --retry 3 -o "$tmp/pmtiles.tar.gz" "$url" && tar -xzf "$tmp/pmtiles.tar.gz" -C "$tmp/out"
      ;;
  esac
  if [ -f "$tmp/out/pmtiles" ]; then
    cp "$tmp/out/pmtiles" "$OC_HOME/bin/pmtiles"
    chmod +x "$OC_HOME/bin/pmtiles"
    rm -rf "$tmp"
    return 0
  fi
  rm -rf "$tmp"
  return 1
}

install_map_assets() {
  tmp="$(mktemp -d)"
  if curl -fsSL --retry 3 -o "$tmp/assets.tar.gz" "$MAP_ASSETS_URL" && tar -xzf "$tmp/assets.tar.gz" -C "$tmp"; then
    src="$(find "$tmp" -maxdepth 1 -type d -name 'basemaps-assets-*' | head -n 1)"
    if [ -n "$src" ] && [ -d "$src/fonts" ] && [ -d "$src/sprites/v4" ]; then
      rm -rf "$OC_HOME/map-assets"
      mkdir -p "$OC_HOME/map-assets/sprites"
      cp -R "$src/fonts" "$OC_HOME/map-assets/fonts"
      cp -R "$src/sprites/v4" "$OC_HOME/map-assets/sprites/v4"
      rm -rf "$tmp"
      return 0
    fi
  fi
  rm -rf "$tmp"
  return 1
}

if [ "${OPENCORES_SKIP_MAPS:-0}" = "1" ]; then
  msg install.skipping pmtiles OPENCORES_SKIP_MAPS=1
else
  if [ -x "$OC_HOME/bin/pmtiles" ] || command -v pmtiles >/dev/null 2>&1; then
    msg install.found pmtiles
  elif install_pmtiles; then
    msg install.installedIn pmtiles "$OC_HOME/bin"
  else
    msg install.pmtilesFailed
  fi
  if [ "${OPENCORES_SKIP_MAP_ASSETS:-0}" = "1" ]; then
    msg install.skipping map-assets OPENCORES_SKIP_MAP_ASSETS=1
  elif [ -d "$OC_HOME/map-assets/fonts" ] && [ -d "$OC_HOME/map-assets/sprites" ]; then
    msg install.found map-assets
  elif install_map_assets; then
    msg install.installedIn map-assets "$OC_HOME/map-assets"
  else
    msg install.fontsFailed
  fi
fi

# --- Model --------------------------------------------------------------------
ram_gb() {
  if [ "$OS" = "Darwin" ]; then
    echo $(($(sysctl -n hw.memsize) / 1073741824))
  else
    awk '/MemTotal/ { printf "%d", ($2 + 524288) / 1048576 }' /proc/meminfo
  fi
}

MODEL_PATH=""
if [ -n "${OPENCORES_MODEL_PATH:-}" ]; then
  [ -f "$OPENCORES_MODEL_PATH" ] || fail_msg install.modelPathMissing "OPENCORES_MODEL_PATH does not exist: %s" "$OPENCORES_MODEL_PATH"
  MODEL_PATH="$OPENCORES_MODEL_PATH"
  msg install.usingModel "$MODEL_PATH"
elif [ "${OPENCORES_SKIP_MODEL:-0}" = "1" ]; then
  msg install.skipping model OPENCORES_SKIP_MODEL=1
else
  RAM="$(ram_gb)"
  # Core-1 from 16 GiB of memory, Core-1 mini below (the file names come from lib/models.json).
  if [ -n "${OPENCORES_MODEL_FILE:-}" ]; then
    CHOICE="$(node "$ROOT/scripts/models.mjs" pick "$OPENCORES_MODEL_FILE")" || exit 1
  else
    CHOICE="$(OPENCORES_RAM_GB="$RAM" node "$ROOT/scripts/models.mjs" choose)"
  fi
  MODEL_REPO="$(printf '%s' "$CHOICE" | cut -f1)"
  MODEL_FILE="$(printf '%s' "$CHOICE" | cut -f2)"
  msg install.modelChoice "$RAM" "$(printf '%s' "$CHOICE" | cut -f3) $MODEL_FILE"
  MODEL_URL="${OPENCORES_MODEL_URL:-$(node "$ROOT/scripts/models.mjs" url "$MODEL_REPO" "$MODEL_FILE")}"
  [ -n "${OPENCORES_MODEL_URL:-}" ] && MODEL_FILE="$(basename "${MODEL_URL%%\?*}")"
  MODEL_PATH="$OC_HOME/models/$MODEL_FILE"
  if [ -f "$MODEL_PATH" ]; then
    msg install.modelPresent "$MODEL_PATH"
  else
    msg install.modelDownloading "$MODEL_URL"
    if ! curl -fL --retry 3 -C - -o "$MODEL_PATH.part" "$MODEL_URL"; then
      rm -f "$MODEL_PATH.part"
      printf '\n' >&2
      msg install.modelUrlFailed >&2
      printf '  %s\n' "$MODEL_URL" >&2
      msg install.modelFailed >&2
      printf '  OPENCORES_MODEL_URL=<url of a .gguf file> ./install.sh\n' >&2
      printf '  OPENCORES_MODEL_PATH=<path to a .gguf file> ./install.sh\n' >&2
      exit 1
    fi
    mv "$MODEL_PATH.part" "$MODEL_PATH"
  fi
fi

# --- App ----------------------------------------------------------------------
msg install.building
(cd "$ROOT" && npm ci && npm run build)
# --- hive daemon (managed by hive/) ---
# The hive daemon has its own dependencies and no build step (hive/NOTES.md).
(cd "$ROOT/hive" && npm ci --omit=dev)
# --- end hive daemon ---

# --- Config -------------------------------------------------------------------
# Creates the config with a random API key on first install; existing values are kept.
OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" init
if [ -n "$MODEL_PATH" ]; then
  OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" set modelPath "$MODEL_PATH"
fi
OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" set lang "$LANG_CODE"

# Knowledge packs installed at the first start: the emergency pack, and the emergency pack in
# the chosen language when there is one (packs/emergency-es for Spanish, ...).
# OPENCORES_SKIP_PACKS=1 skips them.
PACKS=""
if [ "${OPENCORES_SKIP_PACKS:-0}" != "1" ]; then
  LANG_BASE="${LANG_CODE%%-*}"
  for pack in emergency "emergency-$LANG_BASE"; do
    if [ -f "$ROOT/packs/$pack/pack.json" ]; then PACKS="$PACKS${PACKS:+,}$pack"; fi
  done
fi
if [ -n "$PACKS" ]; then
  OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" set pendingPacks "[\"$(printf '%s' "$PACKS" | sed 's/,/","/g')\"]"
  # The emergency packs are built-in content: kept out of the interface, including this message
  # (Settings > Advanced > Built-in content lists them). Other packs are named.
  SHOWN="$(printf '%s' "$PACKS" | tr ',' '\n' | grep -v '^emergency\(-\|$\)' | paste -sd, - || true)"
  if [ -n "$SHOWN" ]; then msg install.packs "$SHOWN"; fi
fi
# The automatic lookup of local emergency information at the first start.
if [ "${OPENCORES_SKIP_LOCAL_LOOKUP:-0}" = "1" ]; then
  OPENCORES_HOME="$OC_HOME" node "$ROOT/scripts/config.mjs" set localLookup.auto false
fi

# --- Command ------------------------------------------------------------------
mkdir -p "$BIN_DIR"
ln -sf "$ROOT/bin/opencores" "$BIN_DIR/opencores"

say ""
msg install.done
say "  $(msg install.start)"
say "  $(msg install.open)     (http://127.0.0.1:8790)"
say "  $(msg install.stop)"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) say "  $(msg install.pathNote "$BIN_DIR" "$BIN_DIR/opencores")" ;;
esac
say ""
msg install.hiveNotice
msg install.telemetryNotice
# Learning on this computer (learn/): off until the user says yes in the app or runs
# `opencores learn on`; only then are its training tools downloaded (scripts/learn.mjs, `setup`).
msg install.learnNotice
if [ "${OPENCORES_SKIP_LOCAL_LOOKUP:-0}" != "1" ]; then msg install.localNotice; fi
# The terms: the short notice here; the app asks for acceptance on first use.
say ""
msg disclaimer.short
msg disclaimer.emergency
msg install.legalNote "$ROOT"
