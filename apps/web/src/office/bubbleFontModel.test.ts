import { describe, expect, it } from "vitest";

import { bubbleFont, bubbleLabel, loadBubbleFont, measureBubbleText, PIXEL_FONT } from "./bubbleFontModel";
import { PASTEL_TOKENS } from "./styles/pastel";
import { PIXEL_AGENTS_TOKENS } from "./styles/pixelAgents";

function fakeContext(widthOf: (text: string) => number) {
    const seen: { font: string; measuredIn: string }[] = [];
    const ctx = {
        font: "",
        measureText(text: string) {
            seen.push({ font: ctx.font, measuredIn: ctx.font });
            return { width: widthOf(text) };
        },
    };
    return { ctx, seen };
}

describe("office bubble font", () => {
    it("uses the bundled pixel font for both office themes", () => {
        expect(PIXEL_FONT).toContain('"Pixelify Sans"');
        for (const scheme of ["light", "dark"] as const) {
            expect(PASTEL_TOKENS[scheme].font).toBe(PIXEL_FONT);
            expect(PIXEL_AGENTS_TOKENS[scheme].font).toBe(PIXEL_FONT);
        }
    });

    it("builds the canvas font with the same weight, rounded size and family list", () => {
        expect(bubbleFont(12.6, PIXEL_FONT)).toBe(`700 13px ${PIXEL_FONT}`);
        expect(bubbleFont(9)).toBe(`700 9px ${PIXEL_FONT}`);
    });

    it("measures text in exactly the font it draws with", () => {
        const { ctx, seen } = fakeContext((text) => text.length * 7.5);
        const width = measureBubbleText(ctx, "ping!", 14, PIXEL_FONT);
        expect(width).toBe(37.5);
        expect(seen).toEqual([{ font: `700 14px ${PIXEL_FONT}`, measuredIn: `700 14px ${PIXEL_FONT}` }]);
        expect(ctx.font).toBe(seen[0]!.font);
    });

    it("applies the theme text case before measuring", () => {
        expect(bubbleLabel("needs you!", "uppercase")).toBe("NEEDS YOU!");
        expect(bubbleLabel("needs you!", "none")).toBe("needs you!");
    });

    it("skips loading when the document has no font set", () => {
        expect(loadBubbleFont(12)).toBeNull();
    });
});
