import { describe, expect, it } from "vitest";

import { cloudPuffs, floatyAt } from "./gardenModel";
import { TILE, VOID, type Layout } from "./officeModel";

const layout = (rows: string[]) => ({ cols: rows[0]!.length, rows: rows.length, tiles: rows.join("").split("").map((c) => (c === "#" ? 2 : VOID)), items: [] }) as unknown as Layout;

describe("pastel outside", () => {
    it("surrounds the room with puffs on every side that faces the sky", () => {
        const puffs = cloudPuffs(layout(["##", "##"]));
        const some = (test: (p: { x: number; y: number }) => boolean) => puffs.some(test);
        expect(some((p) => p.y < 0)).toBe(true);
        expect(some((p) => p.x < 0)).toBe(true);
        expect(some((p) => p.x > 2 * TILE)).toBe(true);
        expect(some((p) => p.y > 2 * TILE)).toBe(true);
        // none in the middle of the room
        expect(some((p) => p.x === TILE && p.y === TILE)).toBe(false);
    });

    it("floats particles upwards and brings them back from the bottom", () => {
        const first = floatyAt(3, 0, 300, 200);
        expect(floatyAt(3, 1, 300, 200).y === first.y).toBe(false);
        for (let sec = 0; sec < 200; sec += 7) {
            const { y } = floatyAt(3, sec, 300, 200);
            expect(y >= -12 && y <= 212).toBe(true);
        }
    });
});
