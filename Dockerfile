# syntax=docker/dockerfile:1
#
# haloHive server, light flavor (SQLite + files in /data), serving the web UI and the packed hh CLI
# (`curl <server>/install.sh | sh`) from one process on :3005. The server runs from source through
# tsx, so the image keeps the repo and its node_modules.
#   docker build -t halohive:local .

ARG NODE_VERSION=24

# Web UI (apps/web, React + Vite). bun installs (from bun.lock); node runs Vite, since bun needs AVX
# and some build hosts lack it. Both images are musl, so the native bindings bun picks match.
FROM oven/bun:1-alpine AS web-deps
WORKDIR /web
COPY apps/web/package.json apps/web/bun.lock ./
RUN bun install --frozen-lockfile

FROM node:${NODE_VERSION}-alpine AS web
WORKDIR /web
COPY --from=web-deps /web/node_modules node_modules
COPY apps/web/ ./
RUN node node_modules/vite/bin/vite.js build

FROM node:${NODE_VERSION}
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
ENV REDISMS_DISABLE_POSTINSTALL=1 \
    ONNXRUNTIME_NODE_INSTALL_CUDA=skip \
    YARN_CACHE_FOLDER=/tmp/.yarn-cache

# 1. Dependencies, from manifests only, so this layer stays cached until a package.json or
# yarn.lock changes. HALOHIVE_INSTALL_SCOPE=none skips the workspaces' own postinstalls (they need
# the sources, step 2); third-party install scripts (node-pty, prisma, ...) still run.
COPY package.json yarn.lock ./
COPY apps/ui/package.json apps/ui/
COPY apps/ui/tools/postinstall/runUiPostinstall.cjs apps/ui/tools/postinstall/
COPY apps/cli/package.json apps/cli/
COPY apps/server/package.json apps/server/
COPY packages/agents/package.json packages/agents/
COPY packages/cli-common/package.json packages/cli-common/
COPY packages/connection-supervisor/package.json packages/connection-supervisor/
COPY packages/release-runtime/package.json packages/release-runtime/
COPY packages/privacy-kit/package.json packages/privacy-kit/
COPY packages/protocol/package.json packages/protocol/
COPY packages/transfers/package.json packages/transfers/
COPY packages/relay-server/package.json packages/relay-server/
COPY scripts/postinstall scripts/postinstall
RUN --mount=type=cache,target=/tmp/.yarn-cache,sharing=locked \
    HALOHIVE_INSTALL_SCOPE=none \
    yarn install --frozen-lockfile --ignore-engines --network-timeout 600000 --non-interactive

# 2. Sources, then the workspace postinstalls skipped above (package builds, prisma client,
# UI patch-package patches).
COPY . .
RUN for ws in packages/privacy-kit packages/protocol packages/release-runtime packages/agents \
        packages/connection-supervisor packages/transfers packages/cli-common \
        apps/server apps/cli apps/ui; do \
        if grep -q '"postinstall"' "$ws/package.json"; then \
            echo "== postinstall $ws" && (cd "$ws" && yarn -s postinstall) || exit 1; \
        fi; \
    done \
    && yarn -s build:packages

# 3. Web UI, built in the web stage; it talks to its own origin.
COPY --from=web /web/dist /opt/halohive/web
RUN node scripts/web/precompress-ui-web-assets.mjs --dir /opt/halohive/web --gzip-only

# 4. The hh CLI tarball served at /v1/cli/package.tgz.
RUN yarn workspace @halohive/cli build \
    && mkdir -p /opt/halohive/cli && yarn -s cli:pack --out /opt/halohive/cli/hh-cli.tgz \
    && rm -rf /opt/halohive/cli/.npm-cache

COPY --chmod=755 apps/server/scripts/run-server.sh /usr/local/bin/run-server
RUN mkdir -p /data && chown node:node /data

ENV NODE_ENV=production \
    PORT=3005 \
    RUN_MIGRATIONS=1 \
    METRICS_ENABLED=false \
    HALOHIVE_SERVER_FLAVOR=light \
    HALOHIVE_DB_PROVIDER=sqlite \
    HALOHIVE_SERVER_LIGHT_DATA_DIR=/data \
    HAPPY_SERVER_LIGHT_DATA_DIR=/data \
    HALOHIVE_SERVER_UI_DIR=/opt/halohive/web \
    HALOHIVE_SERVER_UI_PREFIX=/ \
    HALOHIVE_SERVER_UI_REQUIRED=1 \
    HALOHIVE_CLI_PACKAGE_PATH=/opt/halohive/cli/hh-cli.tgz
USER node
EXPOSE 3005
CMD ["run-server"]
