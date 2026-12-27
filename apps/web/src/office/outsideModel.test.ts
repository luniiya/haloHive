import { describe, expect, it } from "vitest";

import { defaultLayout, FLOOR_WORK, VOID, WALL, type Layout } from "./officeModel";
import { facadeSegments, hasLedgePlant, maxOuterFacadeRow, outsideTheme, windowState } from "./outsideModel";

function layoutFromAscii(rows: string[]): Layout {
    const h = rows.length;
    const w = rows[0]!.length;
    const tiles = rows.flatMap((line) =>
        [...line].map((ch) => (ch === "#" ? WALL : ch === "." ? FLOOR_WORK : VOID)),
    );
    return { cols: w, rows: h, tiles, items: [] };
}

describe("facadeSegments", () => {
    it("emits one continuous outer facade span for a rectangular office", () => {
        const segs = facadeSegments(defaultLayout());
        expect(segs).toHaveLength(22);
        expect(segs.every((s) => s.startRow === 15 && s.endRow === null)).toBe(true);
        expect(segs[0]).toMatchObject({ col: 0, leftEdge: "outer", rightEdge: "continuous" });
        expect(segs[10]).toMatchObject({ col: 10, leftEdge: "continuous", rightEdge: "continuous" });
        expect(segs[21]).toMatchObject({ col: 21, leftEdge: "continuous", rightEdge: "outer" });
    });

    it("handles an L-shaped office with a protruding wing casting a recess onto the shorter wing", () => {
        const l = layoutFromAscii([
            "######",
            "#....#",
            "###..#",
            "  #..#",
            "  ####",
        ]);
        const segs = facadeSegments(l);
        // cols 0..1 end at row 3 (recessed behind col 2 which extends to row 5)
        // cols 2..5 end at row 5 (protruding south wing)
        expect(segs).toEqual([
            expect.objectContaining({ col: 0, startRow: 3, endRow: null, leftEdge: "outer", rightEdge: "continuous" }),
            expect.objectContaining({ col: 1, startRow: 3, endRow: null, leftEdge: "continuous", rightEdge: "recessed", rightProtrusion: 2 }),
            expect.objectContaining({ col: 2, startRow: 5, endRow: null, leftEdge: "outer", rightEdge: "continuous" }),
            expect.objectContaining({ col: 3, startRow: 5, endRow: null, leftEdge: "continuous", rightEdge: "continuous" }),
            expect.objectContaining({ col: 4, startRow: 5, endRow: null, leftEdge: "continuous", rightEdge: "continuous" }),
            expect.objectContaining({ col: 5, startRow: 5, endRow: null, leftEdge: "continuous", rightEdge: "outer" }),
        ]);
        expect(maxOuterFacadeRow(segs, l.rows)).toBe(5);
    });

    it("caps inner courtyard facade segments at the lower solid wing", () => {
        const l = layoutFromAscii([
            "#####",
            "#   #",
            "#   #",
            "#####",
        ]);
        const segs = facadeSegments(l);
        const courtyard = segs.filter((s) => s.endRow !== null);
        expect(courtyard).toEqual([
            expect.objectContaining({ col: 1, startRow: 1, endRow: 3, leftEdge: "recessed", rightEdge: "continuous", leftProtrusion: 3 }),
            expect.objectContaining({ col: 2, startRow: 1, endRow: 3, leftEdge: "continuous", rightEdge: "continuous" }),
            expect.objectContaining({ col: 3, startRow: 1, endRow: 3, leftEdge: "continuous", rightEdge: "recessed", rightProtrusion: 3 }),
        ]);
        const outer = segs.filter((s) => s.endRow === null);
        expect(outer).toHaveLength(5);
        expect(outer.every((s) => s.startRow === 4)).toBe(true);
    });

    it("handles disconnected twin towers with open sky between them", () => {
        const l = layoutFromAscii([
            "##  ##",
            "##  ##",
        ]);
        const segs = facadeSegments(l);
        expect(segs).toEqual([
            expect.objectContaining({ col: 0, startRow: 2, leftEdge: "outer", rightEdge: "continuous" }),
            expect.objectContaining({ col: 1, startRow: 2, leftEdge: "continuous", rightEdge: "outer" }),
            expect.objectContaining({ col: 4, startRow: 2, leftEdge: "outer", rightEdge: "continuous" }),
            expect.objectContaining({ col: 5, startRow: 2, leftEdge: "continuous", rightEdge: "outer" }),
        ]);
    });

    it("ignores surrounding VOID edit margins and tracks only solid building tiles", () => {
        const l = layoutFromAscii([
            "      ",
            "  ##  ",
            "  ##  ",
            "      ",
        ]);
        const segs = facadeSegments(l);
        expect(segs.map((s) => [s.col, s.startRow, s.endRow])).toEqual([
            [2, 3, null],
            [3, 3, null],
        ]);
    });
});

describe("windowState & themes", () => {
    it("is deterministic and lights night offices without lighting daytime offices bright warm", () => {
        expect(windowState(3, 2, 0, true)).toEqual(windowState(3, 2, 0, true));
        let nightLit = 0;
        let dayWarm = 0;
        for (let c = 0; c < 12; c++)
            for (let s = 0; s < 6; s++) {
                if (windowState(c, s, 0, true).lit === "warm" || windowState(c, s, 0, true).lit === "cool") nightLit++;
                if (windowState(c, s, 0, false).lit === "warm") dayWarm++;
            }
        expect(nightLit).toBeGreaterThan(5);
        expect(dayWarm).toBe(0);
    });

    it("only places tiny ledge plants on continuous interior spans on stories 1..5", () => {
        const outer = { col: 0, leftEdge: "outer" as const, rightEdge: "continuous" as const };
        for (let s = 0; s < 8; s++) expect(hasLedgePlant(outer, s)).toBe(false);
        expect(hasLedgePlant({ col: 4, leftEdge: "continuous", rightEdge: "continuous" }, 0)).toBe(false);
    });

    it("provides distinct light and dark themes for both pixel-agents and pastel", () => {
        const paLight = outsideTheme("pixel-agents", "light");
        const paDark = outsideTheme("pixel-agents", "dark");
        const pastelLight = outsideTheme("pastel", "light");
        const pastelDark = outsideTheme("pastel", "dark");
        expect(paLight.dark).toBe(false);
        expect(paDark.dark).toBe(true);
        expect(pastelLight.glass).not.toBe(paLight.glass);
        expect(pastelDark.slab).not.toBe(paDark.slab);
        expect(outsideTheme("unknown-style", "light")).toEqual(paLight);
    });
});
