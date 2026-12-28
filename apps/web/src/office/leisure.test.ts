import { beforeEach, describe, expect, it, vi } from "vitest";

import { LEISURE_PASTEL, LEISURE_PIXEL, leisureArt } from "./leisure";

type Grid = (string | null)[][];

/** Just enough of a 2D context to know the last color of every pixel. */
function fakeCanvas() {
    const grid: Grid = Array.from({ length: 64 }, () => Array<string | null>(64).fill(null));
    const g = {
        fillStyle: "",
        fillRect(x: number, y: number, w: number, h: number) {
            for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (grid[j] && i >= 0 && i < 64) grid[j]![i] = this.fillStyle;
        },
        drawImage() {},
    };
    return { grid, g, width: 0, height: 0, getContext: () => g };
}

beforeEach(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    return () => vi.unstubAllGlobals();
});

describe("office TV art", () => {
    it.each([["pastel", LEISURE_PASTEL], ["pixel agents", LEISURE_PIXEL]])("frames its picture and stands on the floor (%s)", (_name, ink) => {
        const tv = leisureArt(ink).tv;
        const { grid } = tv.img as unknown as ReturnType<typeof fakeCanvas>;
        // the shadow is see-through: only solid pixels hold anything up
        const solid = (x: number, y: number) => grid[y]?.[x]?.startsWith("#") ?? false;

        const show = fakeCanvas();
        tv.overlay!(show.g as unknown as CanvasRenderingContext2D, 0, 0, 0, "working");
        const lit = show.grid.flatMap((row, y) => row.flatMap((color, x) => (color ? [{ x, y }] : [])));
        expect(lit.length).toBeGreaterThan(0);
        // the picture never hangs outside the set
        for (const { x, y } of lit) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) expect(solid(x + dx, y + dy)).toBe(true);

        // from the picture you can follow solid pixels down to a foot on either side
        const seen = new Set<string>();
        const queue = [lit[0]!];
        while (queue.length) {
            const { x, y } = queue.pop()!;
            if (seen.has(`${x},${y}`) || !solid(x, y)) continue;
            seen.add(`${x},${y}`);
            queue.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
        }
        const feet = Array.from({ length: tv.w }, (_, x) => x).filter((x) => seen.has(`${x},${tv.h - 2}`));
        expect(Math.min(...feet)).toBeLessThan(tv.w / 4);
        expect(Math.max(...feet)).toBeGreaterThan((tv.w * 3) / 4);
    });

    it("stays dark while nobody watches", () => {
        const show = fakeCanvas();
        leisureArt(LEISURE_PASTEL).tv.overlay!(show.g as unknown as CanvasRenderingContext2D, 0, 0, 5, "empty");
        expect(show.grid.flat().every((c) => c === null)).toBe(true);
    });
});
