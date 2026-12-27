#!/usr/bin/env sh
# Run bun for apps/web: ./bun.sh install | ./bun.sh run build | ./bun.sh run dev | ./bun.sh run test
#
# Uses the native bun when it works. On CPUs without AVX bun dies with "Illegal
# instruction", and the Docker baseline build lacks wasm-SIMD that Vite needs. There, `install`
# runs in oven/bun (alpine) and `run <script>` runs the same script with node in node:24-alpine
# (both musl, so the native bindings bun installed match).
set -eu
cd "$(dirname "$0")"
if command -v bun >/dev/null 2>&1 && bun --version >/dev/null 2>&1; then
    exec bun "$@"
fi
TTY_FLAGS=""
[ -t 0 ] && TTY_FLAGS="-it"
run_in() {
    image="$1"; shift
    exec docker run --rm $TTY_FLAGS --network host -u "$(id -u):$(id -g)" -e HOME=/tmp \
        -e HALOHIVE_API_TARGET="${HALOHIVE_API_TARGET:-}" \
        -v "$PWD":/app -w /app "$image" "$@"
}
if [ "${1:-}" = "run" ]; then
    shift
    run_in node:24-alpine npm run --silent "$@"
fi
run_in oven/bun:1-alpine bun "$@"
