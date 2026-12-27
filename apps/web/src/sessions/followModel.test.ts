import { describe, expect, it } from "vitest";

import { followsBottom } from "./followModel";

const box = (scrollTop: number, scrollHeight = 2000, clientHeight = 500) => ({ scrollTop, scrollHeight, clientHeight });

describe("followsBottom", () => {
    it("follows near the end", () => expect(followsBottom(false, 0, box(1450))).toBe(true));
    it("stops when the reader scrolls up", () => expect(followsBottom(true, 1500, box(1200))).toBe(false));
    it("keeps following when content grew before our scroll event arrived", () => {
        expect(followsBottom(true, 1500, box(1500, 2400))).toBe(true);
        expect(followsBottom(true, 1200, box(1300))).toBe(true);
    });
    it("does not start following on the way down", () => expect(followsBottom(false, 500, box(900))).toBe(false));
});
