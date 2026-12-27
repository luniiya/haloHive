/* haloHive service worker - app shell cache for offline load.
 *
 * Rules:
 * - Only same-origin GET requests are ever handled. API and socket traffic (/v1, /v2, /v3, /api,
 *   /socket.io, /health, /metrics, websocket upgrades, anything cross-origin or non-GET) is never
 *   intercepted, so it always goes straight to the network and is never cached.
 * - Navigations: network-first; the fresh index.html is stored as the shell, and the cached shell is
 *   served only when the network fails (offline).
 * - Static build assets (/_expo/static, /assets, /icons, /vendor, /monaco, workers, wasm, manifest):
 *   cache-first. Expo emits content-hashed bundle names, so a cached file never goes stale; a new
 *   build references new names.
 * - Updates: a changed sw.js installs in the background and waits; it never takes over a running
 *   page by itself (no automatic skipWaiting). The page can ask it to activate with
 *   postMessage({ type: 'SKIP_WAITING' }). Old caches are removed on activate.
 */
const SW_VERSION = 'v1';
const SHELL_CACHE = `halohive-shell-${SW_VERSION}`;
const ASSET_CACHE = `halohive-assets-${SW_VERSION}`;
const CURRENT_CACHES = new Set([SHELL_CACHE, ASSET_CACHE]);
const SHELL_URL = '/';
const MAX_ASSET_ENTRIES = 300;

const PRECACHE_URLS = [
    SHELL_URL,
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-maskable-512.png',
    '/icons/apple-touch-icon.png',
    '/icons/icon.svg',
];

const NEVER_HANDLE_PREFIXES = ['/v1/', '/v2/', '/v3/', '/api/', '/socket.io', '/health', '/metrics', '/files/'];
const STATIC_PREFIXES = ['/_expo/static/', '/assets/', '/icons/', '/vendor/', '/monaco/'];
const STATIC_EXACT = new Set([
    '/manifest.webmanifest',
    '/favicon.ico',
    '/canvaskit.wasm',
    '/halohive-crypto-json-worker.js',
    '/pierre-diff-worker.js',
    '/pierre-diff-worker-wasm.js',
]);

function isNeverHandled(pathname) {
    return NEVER_HANDLE_PREFIXES.some((prefix) => pathname === prefix.replace(/\/$/, '') || pathname.startsWith(prefix));
}

function isStaticAsset(pathname) {
    return STATIC_EXACT.has(pathname) || STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** Same-origin script/style/font URLs the shell HTML references, so the first offline load works. */
function extractShellAssetUrls(html) {
    const urls = new Set();
    const pattern = /(?:src|href)="(\/[^"#?]+(?:\?[^"#]*)?)"/g;
    let match;
    while ((match = pattern.exec(html)) !== null) {
        const url = match[1];
        if (!url.startsWith('//') && isStaticAsset(new URL(url, self.location.origin).pathname)) {
            urls.add(url);
        }
    }
    return [...urls];
}

async function cacheShellResponse(response) {
    const shellCache = await caches.open(SHELL_CACHE);
    await shellCache.put(SHELL_URL, response.clone());
    const html = await response.text();
    const assetCache = await caches.open(ASSET_CACHE);
    await Promise.all(extractShellAssetUrls(html).map(async (url) => {
        if (await assetCache.match(url)) return;
        try {
            const assetResponse = await fetch(url, { credentials: 'same-origin' });
            if (assetResponse.ok) await assetCache.put(url, assetResponse);
        } catch {
            // Best effort: the asset is cached on first use instead.
        }
    }));
}

async function trimAssetCache() {
    const cache = await caches.open(ASSET_CACHE);
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_ASSET_ENTRIES; i += 1) {
        await cache.delete(keys[i]);
    }
}

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        await Promise.all(PRECACHE_URLS.map(async (url) => {
            try {
                const response = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
                if (!response.ok) return;
                if (url === SHELL_URL) {
                    await cacheShellResponse(response);
                } else {
                    await shellCache.put(url, response);
                }
            } catch {
                // A missing optional file must not block installation.
            }
        }));
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names
            .filter((name) => name.startsWith('halohive-') && !CURRENT_CACHES.has(name))
            .map((name) => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

async function handleNavigation(event) {
    try {
        const response = await fetch(event.request);
        if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
            event.waitUntil(cacheShellResponse(response.clone()));
        }
        return response;
    } catch (error) {
        const cached = await caches.match(SHELL_URL, { cacheName: SHELL_CACHE });
        if (cached) return cached;
        throw error;
    }
}

async function handleStaticAsset(event) {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        event.waitUntil((async () => {
            const cache = await caches.open(ASSET_CACHE);
            await cache.put(event.request, copy);
            await trimAssetCache();
        })());
    }
    return response;
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (isNeverHandled(url.pathname)) return;
    if (request.headers.get('upgrade')) return;

    if (request.mode === 'navigate') {
        event.respondWith(handleNavigation(event));
        return;
    }
    if (isStaticAsset(url.pathname)) {
        event.respondWith(handleStaticAsset(event));
    }
});
