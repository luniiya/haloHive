import { describe, expect, it } from "vitest";

import { PIXEL_MAPS } from "./flightArt";

describe("flight art", () => {
    it("has rows of equal width", () => {
        for (const [name, map] of Object.entries(PIXEL_MAPS)) expect([name, new Set(map.map((r) => r.length)).size]).toEqual([name, 1]);
    });
});
