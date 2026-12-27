import { describe, expect, it } from "vitest";

import { glassTopPane, punchHoles } from "./glass";

const fakeCtx = () => {
    const calls: unknown[][] = [];
    const g = {
        globalCompositeOperation: "source-over",
        fillStyle: "",
        save: () => calls.push(["save"]),
        restore: () => calls.push(["restore"]),
        fillRect: (...a: number[]) => calls.push(["fillRect", g.globalCompositeOperation, ...a]),
    };
    return { g: g as unknown as CanvasRenderingContext2D, calls };
};
const sprite = { img: {} as HTMLCanvasElement, w: 32, h: 32 };

describe("punchHoles", () => {
    it("clears each hole at the sprite's whole-pixel position", () => {
        const { g, calls } = fakeCtx();
        punchHoles(g, { ...sprite, holes: [{ x: 4, y: 6, w: 24, h: 17 }] }, 10.4, 20.6);
        expect(calls).toEqual([["save"], ["fillRect", "destination-out", 14, 27, 24, 17], ["restore"]]);
    });

    it("does nothing for a sprite without glass", () => {
        const { g, calls } = fakeCtx();
        punchHoles(g, sprite, 0, 0);
        expect(calls).toEqual([]);
    });
});

describe("glassTopPane", () => {
    it("opens the sides that continue into more wall and keeps the outline elsewhere", () => {
        const top = { w: 16, h: 16 };
        expect(glassTopPane(top, 0, 2)).toEqual({ x: 2, y: 2, w: 12, h: 12 });
        expect(glassTopPane(top, 2 | 8, 2)).toEqual({ x: 0, y: 2, w: 16, h: 12 });
    });
});
