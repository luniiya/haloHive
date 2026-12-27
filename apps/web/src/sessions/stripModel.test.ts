import { describe, expect, it } from "vitest";

import { stripEdges } from "./stripModel";

describe("stripEdges", () => {
    const at = (scrollLeft: number, scrollWidth = 340) => stripEdges({ scrollLeft, scrollWidth, clientWidth: 240 });

    it("is at both edges when everything fits", () => {
        expect(at(0, 240)).toEqual({ start: true, end: true });
    });

    it("tells which side has more", () => {
        expect(at(0)).toEqual({ start: true, end: false });
        expect(at(50)).toEqual({ start: false, end: false });
        expect(at(100)).toEqual({ start: false, end: true });
    });

    it("forgives fractional scroll positions", () => {
        expect(at(0.6).start).toBe(true);
        expect(at(98.5).end).toBe(true);
    });
});
