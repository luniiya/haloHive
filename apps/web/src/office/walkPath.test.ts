import { describe, expect, it } from "vitest";

import { clearLine, defaultLayout, blockedGrid, FLOOR_WORK, seatsOf, WALL, walkPath, type Layout } from "./officeModel";
import { retarget, step, type Walker } from "./walkModel";

/** Walks one walker to the end, noting every point it passes. */
function trail(w: Walker): { x: number; y: number }[] {
    const out = [{ x: w.x, y: w.y }];
    for (let i = 0; i < 2000 && !w.arrived && !w.gone; i++) out.push((w = step(w, 0.05)));
    return out;
}

describe("walking", () => {
    it("goes round a wall, and over furniture only when boxed in", () => {
        // a wall down the middle, open at the bottom
        const l: Layout = { cols: 3, rows: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((_, i) => (i === 1 || i === 4 ? WALL : FLOOR_WORK)), items: [] };
        const free = l.tiles.map((t) => t === WALL);
        expect(walkPath(l, free, { col: 0, row: 0 }, { col: 2, row: 0 })).toHaveLength(7);
        const boxed = free.map(() => true);
        expect(walkPath(l, boxed, { col: 0, row: 0 }, { col: 2, row: 0 }).length).toBeGreaterThan(0);
        expect(clearLine(l, { x: 0.5, y: 0.5 }, { x: 2.5, y: 0.5 })).toBe(false);
    });

    it("never crosses a wall between any two desks of an office", () => {
        const l = defaultLayout();
        const blocked = blockedGrid(l);
        const desks = seatsOf(l).filter((s) => s.kind === "desk");
        const rest = seatsOf(l).filter((s) => s.kind === "rest");
        const agent = [{ id: "a", harness: "claude", sessionId: null, lastSessionId: null, seatId: null, lastWorkedAt: 0 }];
        for (const from of desks)
            for (const to of [...rest, ...desks]) {
                const [seated] = retarget(l, blocked, [], agent, new Map([["a", { kind: "seat" as const, seat: from }]]), true);
                const [going] = retarget(l, blocked, [seated!], agent, new Map([["a", { kind: "seat" as const, seat: to }]]), false);
                if (going!.arrived) continue;
                const points = trail(going!);
                for (let i = 1; i < points.length; i++) expect(clearLine(l, points[i - 1]!, points[i]!), `${from.id} -> ${to.id}`).toBe(true);
            }
    });
});
