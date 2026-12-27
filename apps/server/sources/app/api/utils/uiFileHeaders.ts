import { extname } from "node:path";

const TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".wasm": "application/wasm",
    ".ttf": "font/ttf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
};

/** Extensions the SPA catch-all serves as files instead of index.html. */
export const UI_STATIC_EXTENSIONS = Object.keys(TYPES);

/** Hashed build output (Vite `assets/`, Expo `_expo/`) never changes, so it is cached for a year.
 * Everything else (index.html, sw.js, the manifest, icons) keeps a stable name and must revalidate. */
export function uiFileHeaders(relPath: string): { contentType: string; cacheControl: string } {
    const path = relPath.replace(/^\/+/, "");
    const hashed = path.startsWith("assets/") || path.startsWith("_expo/");
    return {
        contentType: TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
        cacheControl: hashed && !path.endsWith(".html") ? "public, max-age=31536000, immutable" : "no-cache",
    };
}
