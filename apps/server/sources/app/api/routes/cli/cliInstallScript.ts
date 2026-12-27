import { join } from "node:path";

import { normalizeHttpUrl, resolveConfiguredCanonicalServerUrl } from "@/app/serverUrls/effectiveServerUrls";

/**
 * Packages whose install scripts must run (npm 11 blocks them by default): our own postinstall
 * (unpacks bundled tools) and the pty natives. Not sharp: its prebuilt binaries come as optional
 * deps, and its script only falls back to a source build that fails without node-gyp.
 */
const CLI_ALLOWED_INSTALL_SCRIPTS = [
    "@halohive/cli",
    "node-pty",
    "@homebridge/node-pty-prebuilt-multiarch",
].join(",");

export const CLI_MIN_NODE_MAJOR = 22;
export const CLI_PACKAGE_ROUTE = "/v1/cli/package.tgz";
/** Written under the install prefix: the sha256 of the package installed there, read by `hh update`. */
export const CLI_INSTALLED_SHA256_FILE = "installed.sha256";

/** Where the packed CLI (`npm pack` tarball) lives: HALOHIVE_CLI_PACKAGE_PATH, else <data dir>/cli/hh-cli.tgz. */
export function resolveCliPackagePath(env: NodeJS.ProcessEnv): string | null {
    const explicit = String(env.HALOHIVE_CLI_PACKAGE_PATH ?? "").trim();
    if (explicit) return explicit;
    const dataDir = String(env.HALOHIVE_SERVER_LIGHT_DATA_DIR ?? env.HAPPY_SERVER_LIGHT_DATA_DIR ?? "").trim();
    return dataDir ? join(dataDir, "cli", "hh-cli.tgz") : null;
}

/** The address machines use to reach this server: HALOHIVE_PUBLIC_SERVER_URL, else the request's own origin. */
export function resolveInstallServerUrl(
    env: NodeJS.ProcessEnv,
    request: Readonly<{ protocol?: string; host?: string }>,
): string | null {
    const configured = resolveConfiguredCanonicalServerUrl(env);
    if (configured) return configured;
    const host = String(request.host ?? "").trim();
    if (!host) return null;
    const protocol = request.protocol === "https" ? "https" : "http";
    return normalizeHttpUrl(`${protocol}://${host}`);
}

/** POSIX sh installer: downloads the CLI from this server, installs it under ~/.halohive/cli, links ~/.local/bin/hh. */
export function buildCliInstallScript(serverUrl: string): string {
    const normalized = normalizeHttpUrl(serverUrl);
    if (!normalized || /['\\\s]/.test(normalized)) throw new Error(`Invalid server URL for install script: ${serverUrl}`);

    return `#!/bin/sh
# haloHive CLI (hh) installer, served by ${normalized}
set -eu

SERVER_URL='${normalized}'
PREFIX="\${HALOHIVE_CLI_PREFIX:-$HOME/.halohive/cli}"
BIN_DIR="\${HALOHIVE_BIN_DIR:-$HOME/.local/bin}"

fail() { echo "hh install: $*" >&2; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js ${CLI_MIN_NODE_MAJOR}+ is required (https://nodejs.org)."
command -v npm >/dev/null 2>&1 || fail "npm is required (it ships with Node.js)."
command -v curl >/dev/null 2>&1 || fail "curl is required."
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge ${CLI_MIN_NODE_MAJOR} ] || fail "Node.js ${CLI_MIN_NODE_MAJOR}+ is required, found $(node --version)."

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

echo "Downloading hh from $SERVER_URL ..."
curl -fSL --progress-bar "$SERVER_URL${CLI_PACKAGE_ROUTE}" -o "$TMP_DIR/hh-cli.tgz" \\
    || fail "could not download the CLI from $SERVER_URL${CLI_PACKAGE_ROUTE}"

echo "Installing into $PREFIX ..."
mkdir -p "$PREFIX" "$BIN_DIR"
# onnxruntime-node (local embeddings) otherwise downloads a CUDA build on GPU machines, which 404s
# and fails the whole install. The CPU build is all hh uses.
npm_config_onnxruntime_node_install_cuda=skip npm install --global --prefix "$PREFIX" --no-fund --no-audit --loglevel=error \\
    --allow-scripts=${CLI_ALLOWED_INSTALL_SCRIPTS} "$TMP_DIR/hh-cli.tgz" \\
    || fail "npm install failed"
ln -sf "$PREFIX/bin/hh" "$BIN_DIR/hh"
if command -v sha256sum >/dev/null 2>&1; then SHA=$(sha256sum "$TMP_DIR/hh-cli.tgz"); else SHA=$(shasum -a 256 "$TMP_DIR/hh-cli.tgz"); fi
echo "\${SHA%% *}" > "$PREFIX/${CLI_INSTALLED_SHA256_FILE}"

if command -v fish >/dev/null 2>&1; then
    FISH_DIR="\${XDG_CONFIG_HOME:-$HOME/.config}/fish/completions"
    mkdir -p "$FISH_DIR" && "$BIN_DIR/hh" completion fish > "$FISH_DIR/hh.fish" 2>/dev/null \\
        && echo "Fish completions written to $FISH_DIR/hh.fish" || echo "Could not write fish completions (run: hh completion fish)"
fi

echo "Installed hh $("$BIN_DIR/hh" --version 2>/dev/null || echo '')"
case ":$PATH:" in
    *":$BIN_DIR:"*) ;;
    *) echo "Add $BIN_DIR to your PATH, e.g.: echo 'export PATH=\\"$BIN_DIR:\\$PATH\\"' >> ~/.profile" ;;
esac
[ -n "\${HH_UPDATING:-}" ] || echo "Next: hh setup --relay \\"$SERVER_URL\\""
`;
}
