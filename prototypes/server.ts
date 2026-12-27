// Dev-only prototype server. Serves ./test at /test (like photobloom's test hub).
// Run: bun prototypes/server.ts   then open http://localhost:4173/test/
import { join, extname, normalize } from "node:path";

const ROOT = join(import.meta.dir, "test");
const PORT = Number(process.env.PORT ?? 4173);
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    let path = decodeURIComponent(url.pathname);
    if (path === "/" || path === "/test") return Response.redirect("/test/", 302);
    if (!path.startsWith("/test/")) return new Response("Not Found", { status: 404 });
    path = path.slice("/test".length);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) return new Response("Forbidden", { status: 403 });
    let f = Bun.file(file);
    if (!(await f.exists())) {
      f = Bun.file(join(file, "index.html"));
      if (!(await f.exists())) return new Response("Not Found", { status: 404 });
    }
    return new Response(f, {
      headers: { "Content-Type": MIME[extname(f.name ?? file)] ?? "application/octet-stream", "Cache-Control": "no-cache" },
    });
  },
});

console.log(`haloHive test hub: http://localhost:${PORT}/test/`);
