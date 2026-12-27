import { describe, expect, it } from "vitest";

import { clampZoom, collectImages, NO_ZOOM, pixelated, releaseAction, toggleZoom, zoomAround } from "./imageViewerModel";

const img = (path: string) => ({ path, name: path, mimeType: "image/png" });

describe("collectImages", () => {
    it("lists tool pictures in order, each path once", () => {
        const items = [
            { kind: "text" },
            { kind: "tool", images: [img("a"), img("b")] },
            { kind: "tool" },
            { kind: "tool", images: [img("b"), img("c")] },
        ];
        expect(collectImages(items).map((i) => i.path)).toEqual(["a", "b", "c"]);
    });
});

describe("releaseAction", () => {
    const base = { dx: 0, dy: 0, vx: 0, vy: 0, width: 400, height: 800, hasPrev: true, hasNext: true };

    it("pages after a long drag or a flick", () => {
        expect(releaseAction({ ...base, dx: -120 })).toBe("next");
        expect(releaseAction({ ...base, dx: 120 })).toBe("prev");
        expect(releaseAction({ ...base, dx: -40, vx: -0.8 })).toBe("next");
    });

    it("stays on a short slow drag or at the ends", () => {
        expect(releaseAction({ ...base, dx: -40, vx: -0.1 })).toBe("stay");
        expect(releaseAction({ ...base, dx: -200, hasNext: false })).toBe("stay");
        expect(releaseAction({ ...base, dx: 200, hasPrev: false })).toBe("stay");
    });

    it("closes on a pull down, not up", () => {
        expect(releaseAction({ ...base, dy: 200 })).toBe("close");
        expect(releaseAction({ ...base, dy: 40, vy: 0.9 })).toBe("close");
        expect(releaseAction({ ...base, dy: -300 })).toBe("stay");
    });
});

describe("zoom", () => {
    it("keeps the point under the finger still", () => {
        const z = zoomAround(NO_ZOOM, 2, { x: 100, y: -50 });
        expect(z).toEqual({ scale: 2, x: -100, y: 50 });
        // the image point that sat under (100,-50) at scale 1 is still there
        expect(100 * z.scale + z.x).toBe(100);
    });

    it("double tap zooms in, then back out", () => {
        const z = toggleZoom(NO_ZOOM, { x: 0, y: 0 });
        expect(z.scale).toBe(2.5);
        expect(toggleZoom(z, { x: 10, y: 10 })).toEqual(NO_ZOOM);
    });

    it("clamps pan to the picture's edges and scale to 1..6", () => {
        const fit = { w: 400, h: 300 };
        const view = { w: 400, h: 800 };
        expect(clampZoom({ scale: 2, x: 999, y: 999 }, fit, view)).toEqual({ scale: 2, x: 200, y: 0 });
        expect(clampZoom({ scale: 0.5, x: 10, y: 10 }, fit, view)).toEqual(NO_ZOOM);
        expect(clampZoom({ scale: 20, x: 0, y: 0 }, fit, view).scale).toBe(6);
    });
});

describe("pixelated", () => {
    it("switches to sharp pixels once each image pixel covers two screen pixels", () => {
        expect(pixelated(1, 400, 400)).toBe(false);
        expect(pixelated(2, 400, 400)).toBe(true);
        expect(pixelated(3, 400, 1600)).toBe(false);
        expect(pixelated(4, 400, 1600)).toBe(false);
        expect(pixelated(6, 800, 1600)).toBe(true);
        expect(pixelated(4, 0, 0)).toBe(false);
    });
});
