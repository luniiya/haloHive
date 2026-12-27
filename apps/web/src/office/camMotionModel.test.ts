import { describe, expect, it } from "vitest";

import { addSample, FRICTION_MS, glideStep, SNAP_MS, snapScale, speedOf, velocityOf, type Sample } from "./camMotionModel";

const drag = (pts: [number, number][]) => pts.reduce<Sample[]>((acc, [t, x]) => addSample(acc, { t, x, y: 0 }), []);

describe("velocityOf", () => {
    it("reads the speed of the last moments of a drag", () => {
        const s = drag([
            [0, 0],
            [16, 10],
            [32, 20],
            [48, 30],
        ]);
        expect(velocityOf(s, 48).x).toBeCloseTo(30 / 48);
    });
    it("is zero when the finger rested before lifting", () => {
        const s = drag([
            [0, 0],
            [16, 10],
        ]);
        expect(speedOf(velocityOf(s, 300))).toBe(0);
    });
    it("still reads a slow stream of moves that ends with the lift", () => {
        const s = drag([
            [0, 0],
            [70, 14],
        ]);
        expect(velocityOf(s, 140).x).toBeCloseTo(0.2);
    });
    it("forgets old samples", () => {
        const s = drag([
            [0, 0],
            [500, 100],
            [516, 110],
        ]);
        expect(s).toHaveLength(2);
    });
});

describe("glideStep", () => {
    it("slows down and covers the distance of an exponential glide", () => {
        const step = glideStep({ x: 1, y: 0 }, FRICTION_MS);
        expect(step.v.x).toBeCloseTo(Math.exp(-1));
        expect(step.dx).toBeCloseTo(FRICTION_MS * (1 - Math.exp(-1)));
    });
    it("covers the same distance however the frames are cut", () => {
        let v = { x: 2, y: -1 };
        let x = 0;
        for (let i = 0; i < 60; i++) {
            const s = glideStep(v, 1000 / 60);
            x += s.dx;
            v = s.v;
        }
        expect(x).toBeCloseTo(glideStep({ x: 2, y: -1 }, 1000).dx);
    });
});

describe("snapScale", () => {
    it("eases from the pinch's scale to the whole one", () => {
        expect(snapScale(3.4, 3, 0)).toBe(3.4);
        expect(snapScale(3.4, 3, SNAP_MS)).toBe(3);
        const mid = snapScale(3.4, 3, SNAP_MS / 2);
        expect(mid).toBeLessThan(3.2);
        expect(mid).toBeGreaterThan(3);
    });
});
