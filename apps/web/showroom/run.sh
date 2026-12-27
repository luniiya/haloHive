#!/bin/sh
# Screenshots the Hive test room into .halohive/screenshots/showroom/ (docker only; about a minute).
set -eu
repo=$(cd "$(dirname "$0")/../../.." && pwd)
out=.halohive/screenshots/showroom
mkdir -p "$repo/$out"
docker rm -f hive-showroom >/dev/null 2>&1 || true
trap 'docker rm -f hive-showroom >/dev/null 2>&1 || true' EXIT
docker run -d --rm --name hive-showroom -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$repo":/w0 -w /w0/apps/web node:24-alpine \
    timeout 300 node node_modules/vite/bin/vite.js --port 5199 --host 127.0.0.1 >/dev/null
timeout 250 docker run --rm --network container:hive-showroom -e HOME=/tmp -v "$repo":/w0 mcr.microsoft.com/playwright:v1.63.0-noble sh -c \
    "mkdir /tmp/s && cd /tmp/s && npm i playwright@1.63.0 >/dev/null 2>&1; cp /w0/apps/web/showroom/shot.cjs . && sleep 3; timeout 180 node shot.cjs http://127.0.0.1:5199/showroom/index.html /w0/$out; code=\$?; chown $(id -u):$(id -g) /w0/$out/*.png; exit \$code"
