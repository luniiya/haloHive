import { describe, expect, it } from "vitest";

import { CHANNEL_TICKS, CHANNELS, drawShow } from "./tvShows";

describe("office TV", () => {
    it("plays every channel and stays inside the screen", () => {
        const drawn = new Set<string>();
        for (let channel = 0; channel < CHANNELS.length; channel++) {
            const colors: string[] = [];
            for (let tick = channel * CHANNEL_TICKS + 2; tick < (channel + 1) * CHANNEL_TICKS; tick++) {
                const g = {
                    fillStyle: "",
                    fillRect(x: number, y: number, w: number, h: number) {
                        expect(x >= 3 && y >= 4 && x + w <= 29 && y + h <= 17).toBe(true);
                        colors.push(this.fillStyle);
                    },
                };
                drawShow(g as unknown as CanvasRenderingContext2D, 3, 4, tick);
            }
            drawn.add(colors[0]!);
        }
        expect(CHANNELS.length).toBeGreaterThanOrEqual(6);
        expect(drawn.size).toBe(CHANNELS.length);
    });
});
