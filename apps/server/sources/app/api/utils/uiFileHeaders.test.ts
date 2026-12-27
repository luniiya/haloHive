import { describe, expect, it } from "vitest";
import { UI_STATIC_EXTENSIONS, uiFileHeaders } from "./uiFileHeaders";

describe("uiFileHeaders", () => {
    it("caches hashed build assets for a year", () => {
        expect(uiFileHeaders("assets/index-abc123.js")).toEqual({ contentType: "text/javascript; charset=utf-8", cacheControl: "public, max-age=31536000, immutable" });
        expect(uiFileHeaders("_expo/static/js/web/entry.js").cacheControl).toContain("immutable");
    });

    it("revalidates files with stable names", () => {
        expect(uiFileHeaders("sw.js").cacheControl).toBe("no-cache");
        expect(uiFileHeaders("icons/icon-192.png")).toEqual({ contentType: "image/png", cacheControl: "no-cache" });
        expect(uiFileHeaders("index.html").cacheControl).toBe("no-cache");
    });

    it("serves the web manifest as a manifest", () => {
        expect(uiFileHeaders("manifest.webmanifest").contentType).toBe("application/manifest+json; charset=utf-8");
        expect(UI_STATIC_EXTENSIONS).toContain(".webmanifest");
    });

    it("falls back to octet-stream", () => {
        expect(uiFileHeaders("assets/blob.bin").contentType).toBe("application/octet-stream");
    });
});
