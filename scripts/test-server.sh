#!/bin/sh
# haloHive test stack: light server (SQLite, no Postgres/Redis) + Expo web UI.
#   API: http://localhost:3015   UI: http://localhost:8091
# Data lives in .test-server/ (gitignored). Delete .test-server/data to start fresh.
#
# Usage: scripts/test-server.sh start|stop|restart|status|logs [server|ui]|reset
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DIR="$ROOT/.test-server"
API_PORT=${HH_TEST_API_PORT:-3015}
UI_PORT=${HH_TEST_UI_PORT:-8091}
mkdir -p "$DIR/logs" "$DIR/run" "$DIR/bin"

# yarn 1 is what the repo scripts call; provide it if it's not installed
if ! command -v yarn >/dev/null 2>&1 && [ ! -x "$DIR/bin/yarn" ]; then
  printf '#!/bin/sh\nexec npx -y yarn@1.22.22 "$@"\n' > "$DIR/bin/yarn"
  chmod +x "$DIR/bin/yarn"
fi
export PATH="$DIR/bin:$PATH"

alive() { [ -f "$DIR/run/$1.pid" ] && kill -0 "$(cat "$DIR/run/$1.pid")" 2>/dev/null; }

wait_http() { # name url tries
  i=0
  while [ $i -lt "$3" ]; do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$2" || true)
    [ "$code" != "000" ] && { echo "$1 up: $2"; return 0; }
    alive "$1" || { echo "$1 died, see $DIR/logs/$1.log"; tail -20 "$DIR/logs/$1.log"; return 1; }
    i=$((i + 1)); sleep 3
  done
  echo "$1 not answering yet, see $DIR/logs/$1.log"
}

start_server() {
  alive server && { echo "server already running"; return; }
  (
    cd "$ROOT/apps/server"
    export HALOHIVE_DB_PROVIDER=sqlite PORT="$API_PORT" METRICS_ENABLED=false \
      HALOHIVE_SERVER_LIGHT_DATA_DIR="$DIR/data" HAPPY_SERVER_LIGHT_DATA_DIR="$DIR/data"
    setsid node ../../node_modules/.bin/tsx --tsconfig ./tsconfig.json ./scripts/dev.light.ts \
      < /dev/null > "$DIR/logs/server.log" 2>&1 &
    echo $! > "$DIR/run/server.pid"
  )
  wait_http server "http://localhost:$API_PORT/" 60
}

start_ui() {
  alive ui && { echo "ui already running"; return; }
  (
    cd "$ROOT/apps/ui"
    export EXPO_PUBLIC_HALOHIVE_SERVER_URL="http://localhost:$API_PORT" EXPO_UNSTABLE_WEB_MODAL=1 BROWSER=none
    setsid sh -c "node ./scripts/ensureWorkspacePackagesBuilt.mjs && exec node ../../node_modules/.bin/expo start --web --port $UI_PORT" \
      < /dev/null > "$DIR/logs/ui.log" 2>&1 &
    echo $! > "$DIR/run/ui.pid"
  )
  wait_http ui "http://localhost:$UI_PORT/" 80
}

stop_one() {
  if alive "$1"; then
    # setsid made each one a process group leader: kill the whole group
    kill -- "-$(cat "$DIR/run/$1.pid")" 2>/dev/null || kill "$(cat "$DIR/run/$1.pid")" 2>/dev/null || true
    echo "$1 stopped"
  fi
  rm -f "$DIR/run/$1.pid"
}

status() {
  for s in server ui; do
    if alive $s; then echo "$s: running (pid $(cat "$DIR/run/$s.pid"))"; else echo "$s: stopped"; fi
  done
  echo "API http://localhost:$API_PORT  UI http://localhost:$UI_PORT"
}

case "${1:-status}" in
  start) start_server; start_ui; status ;;
  stop) stop_one ui; stop_one server ;;
  restart) stop_one ui; stop_one server; sleep 1; start_server; start_ui; status ;;
  status) status ;;
  logs) tail -f "$DIR/logs/${2:-server}.log" ;;
  reset) stop_one ui; stop_one server; rm -rf "$DIR/data"; echo "data wiped; run start" ;;
  *) echo "usage: $0 start|stop|restart|status|logs [server|ui]|reset"; exit 1 ;;
esac
