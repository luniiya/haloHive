import { describe, expect, it } from "vitest";
import { headTop } from "./seasonArt";
import { chibiFor } from "./chibis";
import { hatFor, previewSeason, seasonFor } from "./seasonModel";

describe("seasons", () => {
    it("follows the website's dates", () => {
        expect(seasonFor(new Date(2026, 9, 5))).toBe("halloween");
        expect(seasonFor(new Date(2026, 11, 1))).toBe("xmas");
        expect(seasonFor(new Date(2026, 11, 31))).toBe("newyear");
        expect(seasonFor(new Date(2027, 0, 2))).toBe("newyear");
        expect(seasonFor(new Date(2026, 2, 14))).toBe("piday");
        expect(seasonFor(new Date(2026, 10, 28))).toBe("none");
    });

    it("can be previewed from the address", () => {
        expect(previewSeason("?event=halloween")).toBe("halloween");
        expect(previewSeason("?event=nope")).toBeNull();
        expect(previewSeason("")).toBeNull();
    });

    it("dresses some agents, the same way all day", () => {
        const day = new Date(2026, 11, 3, 9);
        const ids = Array.from({ length: 100 }, (_, i) => `agent-${i}`);
        const worn = ids.map((id) => hatFor("xmas", id, day));
        expect(worn.filter(Boolean).length).toBeGreaterThan(25);
        expect(worn.filter(Boolean).length).toBeLessThan(65);
        expect(ids.map((id) => hatFor("xmas", id, new Date(2026, 11, 3, 23)))).toEqual(worn);
        expect(hatFor("none", "agent-1", day)).toBeNull();
    });

    it("finds the top of a head", () => {
        const head = headTop(chibiFor("claude").frame("idle", 0));
        expect(head).toEqual({ x: 8, y: 1 });
    });
});
