// Starts the web dev setup on one port: the first free port at or after HALOHIVE_WEB_PORT (default 7270).
//
// That port is a small proxy. API paths (and their websockets, e.g. /v1/updates) go to the haloHive
// server (HALOHIVE_WEB_API_URL, default http://localhost:3005); everything else goes to Expo, which runs
// on the next free port. The web app then talks to its own origin, so it works from any machine that
// can reach this one port (no CORS, no second firewall hole). HALOHIVE_WEB_API_URL=off runs Expo
// directly on the public port instead.
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const DEFAULT_WEB_PORT = 7270;
export const DEFAULT_API_URL = 'http://localhost:3005';
const API_PATH_PREFIXES = ['/v1/', '/v2/', '/v3/'];
const API_EXACT_PATHS = new Set(['/v1', '/v2', '/v3', '/health', '/ready', '/install.sh']);

export function resolveBaseWebPort(env = process.env) {
  const raw = env.HALOHIVE_WEB_PORT ?? env.RCT_METRO_PORT;
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : DEFAULT_WEB_PORT;
}

/** The API origin to proxy to, or null when proxying is turned off. */
export function resolveApiTarget(env = process.env) {
  const raw = String(env.HALOHIVE_WEB_API_URL ?? '').trim();
  if (raw === 'off' || raw === '0' || raw === 'false') return null;
  const url = new URL(raw || DEFAULT_API_URL);
  return { hostname: url.hostname, port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)) };
}

export function isApiPath(rawUrl) {
  const path = String(rawUrl ?? '').split('?')[0];
  return API_EXACT_PATHS.has(path) || API_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/** Returns the first port in [base, base + maxTries) for which `isFree(port)` resolves true. */
export async function findFreePort(base, isFree, maxTries = 50) {
  for (let port = base; port < base + maxTries && port < 65536; port += 1) {
    if (await isFree(port)) return port;
  }
  throw new Error(`No free port in ${base}..${base + maxTries - 1}`);
}

/** True when nothing is listening on the port (checked on all interfaces, like Metro binds). */
export function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen({ port, exclusive: true });
  });
}

/** Raw HTTP/1.1 request head for replaying an upgrade request to the upstream. */
export function buildUpgradeHead(req) {
  const lines = [`${req.method} ${req.url} HTTP/1.1`];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n`;
}

/** Same-port proxy: API paths to `api`, everything else to `web`. Both are `{ hostname, port }`. */
export function createDevProxy({ api, web }) {
  const pick = (url) => (isApiPath(url) ? api : web);

  const server = http.createServer((req, res) => {
    const target = pick(req.url);
    const upstream = http.request(
      { hostname: target.hostname, port: target.port, method: req.method, path: req.url, headers: req.headers },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstream.on('error', (error) => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'content-type': 'text/plain' });
      res.end(`haloHive dev proxy: ${target.hostname}:${target.port} is not reachable (${error.code ?? error.message})`);
    });
    req.pipe(upstream);
  });

  server.on('upgrade', (req, socket, head) => {
    const target = pick(req.url);
    const upstream = net.connect(target.port, target.hostname, () => {
      upstream.write(buildUpgradeHead(req));
      if (head?.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  return server;
}

// No --web: it opens a browser on the raw Expo port. Open the proxy port instead.
function runExpo(port) {
  const child = spawn('expo', ['start', '--port', String(port), ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, EXPO_UNSTABLE_WEB_MODAL: '1' },
  });
  child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
  return child;
}

async function main() {
  const publicPort = await findFreePort(resolveBaseWebPort(), isPortFree);
  const api = resolveApiTarget();
  if (!api) {
    console.log(`haloHive web: http://localhost:${publicPort}`);
    runExpo(publicPort);
    return;
  }
  const expoPort = await findFreePort(publicPort + 1, isPortFree);
  const proxy = createDevProxy({ api, web: { hostname: '127.0.0.1', port: expoPort } });
  await new Promise((resolve) => proxy.listen(publicPort, resolve));
  console.log(`haloHive web: http://localhost:${publicPort} (API -> ${api.hostname}:${api.port}, Expo on ${expoPort})`);
  runExpo(expoPort);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
