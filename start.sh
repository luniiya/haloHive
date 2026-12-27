#!/usr/bin/env bash
# Local dev: API server (SQLite) on :3005 and the web UI on :7270.
# The web port proxies the API too, so open http://<this-machine>:7270/ only.
# Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v yarn >/dev/null 2>&1; then
    for dir in "$HOME"/.npm/_npx/*/node_modules/.bin; do
        if [[ -x "$dir/yarn" ]]; then export PATH="$dir:$PATH"; break; fi
    done
fi
command -v yarn >/dev/null 2>&1 || { echo "yarn 1 not found (npm i -g yarn)"; exit 1; }

DATA_DIR="${HALOHIVE_DEV_DATA_DIR:-$HOME/.halohive/dev-server-light}"
API_PORT="${PORT:-3005}"
mkdir -p "$DATA_DIR"

[[ -d node_modules ]] || yarn install

# The server serves the packed hh CLI for `curl <server>/install.sh | sh`. Build it once in the
# background (about a minute); rebuild after CLI changes with: yarn cli:pack --out "$CLI_PACKAGE"
CLI_PACKAGE="$DATA_DIR/cli/hh-cli.tgz"
PACK_PID=""
mkdir -p "$(dirname "$CLI_PACKAGE")"
if [[ ! -f "$CLI_PACKAGE" ]]; then
    echo "Packing the hh CLI in the background (log: $DATA_DIR/cli/pack.log) ..."
    setsid yarn -s cli:pack --out "$CLI_PACKAGE" >"$DATA_DIR/cli/pack.log" 2>&1 &
    PACK_PID=$!
fi

SERVER_PID=""
WEB_PID=""
cleanup() {
    trap - INT TERM EXIT
    # Each service runs in its own process group (setsid), so this also stops expo/tsx children.
    for pid in $SERVER_PID $WEB_PID ${PACK_PID:-}; do kill -TERM -- "-$pid" 2>/dev/null || true; done
    wait 2>/dev/null || true
    exit 0
}
trap cleanup INT TERM EXIT

# Metrics (:9090) off in dev: it collides with other local services and nothing scrapes it here.
HALOHIVE_CLI_PACKAGE_PATH="$CLI_PACKAGE" METRICS_ENABLED=false HAPPY_SERVER_LIGHT_DATA_DIR="$DATA_DIR" PORT="$API_PORT" setsid yarn -s server:light &
SERVER_PID=$!

HALOHIVE_WEB_API_URL="http://localhost:$API_PORT" setsid yarn -s ui:web &
WEB_PID=$!

echo "haloHive dev: api :$API_PORT, web :7270 (next free port if taken), data $DATA_DIR. Ctrl+C to quit."
wait
