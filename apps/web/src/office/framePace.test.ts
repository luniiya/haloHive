import { describe, expect, it } from "vitest";

import { dueFrame, FRAME_MS } from "./framePace";

describe("dueFrame", () => {
    it("draws every second frame of a 60 Hz screen", () => {
        const drawn: number[] = [];
        let last = -Infinity;
        for (let i = 0; i < 12; i++) {
            const now = i * (1000 / 60);
            if (dueFrame(now, last)) {
                drawn.push(i);
                last = now;
            }
        }
        expect(drawn).toEqual([0, 2, 4, 6, 8, 10]);
    });

    it("draws every fourth frame of a 120 Hz screen", () => {
        let count = 0;
        let last = -Infinity;
        for (let i = 0; i < 120; i++) {
            const now = i * (1000 / 120);
            if (dueFrame(now, last)) {
                count++;
                last = now;
            }
        }
        expect(count).toBe(30);
    });

    it("waits until a frame is nearly due", () => {
        expect(dueFrame(10, 0)).toBe(false);
        expect(dueFrame(FRAME_MS, 0)).toBe(true);
    });
});
