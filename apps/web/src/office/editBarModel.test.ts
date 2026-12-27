import { describe, expect, it } from "vitest";

import { FLOOR_KITCHEN, FLOOR_REST, FLOOR_WORK, VOID } from "./officeModel";
import { cardThumbKey, pickNextPreview, previewableCards, previewZoom } from "./editBarModel";

describe("editBarModel", () => {
    it("skips VOID erase cards from category previews and formats thumb keys", () => {
        const cards = [{ tile: FLOOR_WORK }, { tile: FLOOR_REST }, { tile: FLOOR_KITCHEN }, { tile: VOID }];
        const previews = previewableCards(cards);
        expect(previews).toHaveLength(3);
        expect(previews.map(cardThumbKey)).toEqual([`t${FLOOR_WORK}`, `t${FLOOR_REST}`, `t${FLOOR_KITCHEN}`]);
        expect(cardThumbKey({ item: "elevator" })).toBe("elevator");
        expect(cardThumbKey({ style: "pastel" })).toBe("s:pastel");
        expect(cardThumbKey({ chair: "racing" })).toBe("c:racing");
        expect(cardThumbKey({ chair: null })).toBe("c:none");
        expect(previewableCards([{ chair: "swivel" }, { chair: null }])).toEqual([{ chair: "swivel" }]);
    });

    it("always picks a different preview index when a category has multiple items", () => {
        expect(pickNextPreview(0, 1, () => 0.5)).toBe(0);
        for (let cur = 0; cur < 4; cur++) {
            for (const r of [0, 0.34, 0.67, 0.99]) {
                const next = pickNextPreview(cur, 4, () => r);
                expect(next).toBeGreaterThanOrEqual(0);
                expect(next).toBeLessThan(4);
                expect(next).not.toBe(cur);
            }
        }
    });

    it("computes integer pixel zoom fitting within the category tile bounds", () => {
        expect(previewZoom(16, 16, 62, 48, 2)).toBe(2);
        expect(previewZoom(32, 32, 62, 48, 2)).toBe(1);
        expect(previewZoom(32, 48, 62, 48, 2)).toBe(1);
        expect(previewZoom(32, 20, 66, 48, 2)).toBe(2);
    });
});
