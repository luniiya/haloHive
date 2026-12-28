import { describe, expect, it } from "vitest";

import { clampCam, fitCam, fitScale, maxScale, panBy, wheelZoomFactor, zoomAt, type View } from "./cameraModel";

const view: View = { w: 800, h: 600, dpr: 1, artW: 400, artH: 200 };

describe("fit", () => {
    it("picks the biggest whole scale that shows the whole room, centered", () => {
        expect(fitScale(view)).toBe(2);
        expect(fitCam(view)).toEqual({ scale: 2, x: 0, y: 100 });
    });
    it("counts device pixels", () => {
        expect(fitScale({ ...view, dpr: 3 })).toBe(6);
    });
    it("never goes below 1", () => {
        expect(fitScale({ ...view, w: 10, h: 10 })).toBe(1);
    });
});

describe("maxScale", () => {
    it("allows four times the fit", () => {
        expect(maxScale(view)).toBe(8);
    });
    it("is capped by canvas size", () => {
        expect(maxScale({ ...view, dpr: 3 })).toBe(14); // fit 6, 4x would be 24
    });
});

describe("zoomAt", () => {
    it("keeps the art under the pointer in place", () => {
        const c = zoomAt(fitCam(view), view, 4, 400, 300);
        // the art pixel under (400, 300) was (200, 100); at scale 4 it is still under the pointer
        expect({ x: 400 - 200 * 4, y: 300 - 100 * 4 }).toEqual({ x: c.x, y: c.y });
        expect(c.scale).toBe(4);
    });
    it("clamps the scale", () => {
        expect(zoomAt(fitCam(view), view, 99, 0, 0).scale).toBe(8);
        expect(zoomAt(fitCam(view), view, 0, 0, 0).scale).toBe(1);
    });
});

describe("panning", () => {
    it("can't drag a zoomed room off screen", () => {
        const c = zoomAt(fitCam(view), view, 4, 400, 300); // room 1600x800
        expect(panBy(c, view, 10_000, 10_000)).toMatchObject({ x: 0, y: 0 });
        expect(panBy(c, view, -10_000, -10_000)).toMatchObject({ x: 800 - 1600, y: 600 - 800 });
    });
    it("keeps a room that fits centered", () => {
        expect(clampCam({ scale: 1, x: 300, y: -50 }, view)).toEqual({ scale: 1, x: 200, y: 200 });
    });
});

describe("outside padding", () => {
    const padded: View = { ...view, pad: { top: 20, right: 0, bottom: 100, left: 0 } };
    it("fits the room with the sky above and the building below", () => {
        // 200 + 20 + 100 = 320 art px tall: scale 1 fits 600, 2 does not (640)
        expect(fitScale(padded)).toBe(1);
        // framed box 320 tall centered in 600: starts at 140, the room 20 below that
        expect(fitCam(padded)).toEqual({ scale: 1, x: 200, y: 160 });
    });
    it("lets you pan into the padding but not past it", () => {
        const zoomed = { scale: 4, x: 0, y: 0 };
        // room 800 tall + 80 sky + 400 building at scale 4: y may go from 80 (sky top at 0) to 600 - 800 - 400 = -600
        expect(clampCam({ ...zoomed, y: 500 }, padded).y).toBe(80);
        expect(clampCam({ ...zoomed, y: -5000 }, padded).y).toBe(-600);
        expect(clampCam({ ...zoomed, y: -300 }, padded).y).toBe(-300);
    });
});

describe("live gestures", () => {
    it("keeps an in-between scale while pinching", () => {
        const c = zoomAt(fitCam(view), view, 3.4, 400, 300, false);
        expect(c.scale).toBe(3.4);
        expect(panBy(c, view, 5, 0, false).scale).toBe(3.4);
    });
    it("still bounds it", () => {
        expect(zoomAt(fitCam(view), view, 50, 0, 0, false).scale).toBe(8);
        expect(zoomAt(fitCam(view), view, 0.2, 0, 0, false).scale).toBe(1);
    });
});

describe("a card over the view", () => {
    const covered: View = { ...view, cover: { right: 300, bottom: 0 } };
    it("lets every corner of the room come to the middle of what is left free", () => {
        const c = zoomAt(fitCam(view), view, 4, 400, 300); // room 1600x800
        expect(panBy(c, covered, -10_000, -10_000)).toMatchObject({ x: 250 - 1600, y: 300 - 800 });
        expect(panBy(c, covered, 10_000, 10_000)).toMatchObject({ x: 250, y: 300 });
    });
    it("does not move the whole room", () => {
        expect(fitCam(covered)).toEqual(fitCam(view));
    });
});

describe("wheelZoomFactor", () => {
    const factor = (deltaY: number, deltaMode = 0, ctrlKey = false, metaKey = false) =>
        wheelZoomFactor({ deltaY, deltaMode, ctrlKey, metaKey }, view.h);

    it("preserves fractional pinches and composes small events proportionally", () => {
        const small = factor(-0.25, 0, true);
        expect(small).toBeGreaterThan(factor(-0.25));
        expect(small).toBeLessThan(1.01);
        expect(small ** 4).toBeCloseTo(factor(-1, 0, false, true), 10);
        expect(small * factor(0.25, 0, true)).toBeCloseTo(1, 10);
        expect(factor(0)).toBe(1);
    });

    it("normalizes line and page distances before applying sensitivity", () => {
        expect(factor(1.5, 1)).toBeCloseTo(factor(24), 10);
        expect(factor(-0.1, 2)).toBeCloseTo(factor(-60), 10);
    });

    it.each([true, false])("caps extreme flicks in both directions (pinch %s)", (pinch) => {
        expect(factor(-1e6, 0, pinch)).toBeLessThan(1.2);
        expect(factor(1e6, 0, pinch)).toBeGreaterThan(0.83);
        expect(factor(1e6, 0, pinch)).toEqual(factor(1000, 0, pinch));
    });
});
