// haloHive service worker. Makes the app installable (Brave on Android wants a fetch handler)
// and lets the shell open offline. API, sockets and the CLI installer are never cached.
const CACHE = "halohive-v1";
const SHELL = "/index.html";
const SKIP = ["/v1/", "/v2/", "/install.sh", "/sw.js"];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((c) => c.addAll([SHELL, "/manifest.webmanifest", "/favicon.png"]))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin || SKIP.some((p) => url.pathname.startsWith(p))) return;

    // pages: network first, fall back to the cached shell when offline
    if (req.mode === "navigate") {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res.ok) {
                        const copy = res.clone();
                        void caches.open(CACHE).then((c) => c.put(SHELL, copy));
                    }
                    return res;
                })
                .catch(() => caches.match(SHELL).then((hit) => hit || Response.error())),
        );
        return;
    }

    // hashed build assets never change: cache first
    if (url.pathname.startsWith("/assets/")) {
        event.respondWith(
            caches.match(req).then(
                (hit) =>
                    hit ||
                    fetch(req).then((res) => {
                        if (res.ok) {
                            const copy = res.clone();
                            void caches.open(CACHE).then((c) => c.put(req, copy));
                        }
                        return res;
                    }),
            ),
        );
        return;
    }

    // icons and the rest: network, cache as a fallback
    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res.ok) {
                    const copy = res.clone();
                    void caches.open(CACHE).then((c) => c.put(req, copy));
                }
                return res;
            })
            .catch(() => caches.match(req).then((hit) => hit || Response.error())),
    );
});
