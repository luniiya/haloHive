import { describe, expect, it } from "vitest";

import { textMatches } from "./searchModel";

describe("textMatches", () => {
    it("matches every word, ignoring case and accents", () => {
        expect(textMatches("THEME dark", ["Appearance", "Theme", "System Light Dark"])).toBe(true);
        expect(textMatches("theme blue", ["Theme", "Dark"])).toBe(false);
        expect(textMatches("francais", ["Français"])).toBe(true);
    });

    it("matches everything for an empty query and skips missing texts", () => {
        expect(textMatches("  ", [])).toBe(true);
        expect(textMatches("a", [null, undefined, "abc"])).toBe(true);
    });
});
