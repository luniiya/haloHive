import { describe, expect, it } from "vitest";

import { cloudParallaxOffset, CLOUD_DEPTH, wrapCloud } from "./cloudParallaxModel";

describe("cloudParallaxOffset", () => {
    it("keeps clouds still when the camera has not panned", () => {
        expect(cloudParallaxOffset({ x: 0, y: 0 }, CLOUD_DEPTH.far)).toEqual({ x: 0, y: 0 });
    });

    it("moves both axes at the layer's depth fraction", () => {
        expect(cloudParallaxOffset({ x: 100, y: -40 }, CLOUD_DEPTH.mid)).toEqual({ x: 22, y: -8.8 });
    });

    it("moves deeper layers further for the same pan", () => {
        const cam = { x: 120, y: 80 };
        const far = cloudParallaxOffset(cam, CLOUD_DEPTH.far);
        const near = cloudParallaxOffset(cam, CLOUD_DEPTH.near);
        expect(near.x).toBeGreaterThan(far.x);
        expect(near.y).toBeGreaterThan(far.y);
    });

    it("mirrors positive and negative pan offsets", () => {
        const cam = { x: 90, y: 60 };
        const pos = cloudParallaxOffset(cam, CLOUD_DEPTH.near);
        const neg = cloudParallaxOffset({ x: -cam.x, y: -cam.y }, CLOUD_DEPTH.near);
        expect(neg.x).toBe(-pos.x);
        expect(neg.y).toBe(-pos.y);
    });

    it("clamps depth to the 0..1 range", () => {
        expect(cloudParallaxOffset({ x: 50, y: 50 }, 2)).toEqual({ x: 50, y: 50 });
        expect(cloudParallaxOffset({ x: 50, y: 50 }, -1)).toEqual({ x: 0, y: 0 });
    });
});

describe("wrapCloud", () => {
    it("leaves values already inside the span unchanged", () => {
        expect(wrapCloud(0, 100)).toBe(0);
        expect(wrapCloud(37.5, 100)).toBe(37.5);
    });

    it("wraps positive offsets past the end of the span", () => {
        expect(wrapCloud(125, 100)).toBe(25);
        expect(wrapCloud(250, 100)).toBe(50);
    });

    it("wraps negative offsets into the span instead of clipping", () => {
        expect(wrapCloud(-1, 100)).toBe(99);
        expect(wrapCloud(-125, 100)).toBe(75);
        expect(wrapCloud(-250, 100)).toBe(50);
    });

    it("keeps a cloud's position continuous across a seamless wrap boundary", () => {
        const span = 300;
        const base = 290;
        expect(wrapCloud(base + 20, span)).toBeCloseTo(10);
        expect(wrapCloud(base - 310, span)).toBeCloseTo(280);
    });

    it("handles an invalid span without producing NaN", () => {
        expect(wrapCloud(10, 0)).toBe(0);
        expect(wrapCloud(Number.NaN, 100)).toBe(0);
    });
});
