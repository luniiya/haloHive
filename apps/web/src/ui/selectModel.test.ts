import { describe, expect, it } from "vitest";

import { edgeIndex, EDGE, GAP, matchIndex, MAX_LIST_HEIGHT, openIndex, placeList, stepIndex } from "./selectModel";

const view = { width: 1000, height: 800 };
const at = (top: number, left = 100, width = 160) => ({ top, bottom: top + 30, left, width });

describe("placeList", () => {
    it("opens downward when the list fits below", () => {
        expect(placeList(at(100), { width: 160, height: 200 }, view)).toEqual({ placement: "bottom", top: 130 + GAP, left: 100, minWidth: 160, maxHeight: MAX_LIST_HEIGHT });
    });

    it("opens upward near the bottom, as in the composer, ending just over the trigger", () => {
        const box = placeList(at(700), { width: 160, height: 200 }, view);
        expect(box.placement).toBe("top");
        expect(box.top).toBe(700 - GAP - 200);
        expect(box.top + 200).toBe(700 - GAP);
    });

    it("stays downward when neither side fits and below has more room, and scrolls instead", () => {
        const box = placeList(at(300), { width: 160, height: 900 }, { width: 1000, height: 700 });
        expect(box.placement).toBe("bottom");
        expect(box.maxHeight).toBe(MAX_LIST_HEIGHT);
        const tight = placeList(at(300), { width: 160, height: 900 }, { width: 1000, height: 420 });
        expect(tight.placement).toBe("top");
        expect(tight.maxHeight).toBe(300 - GAP - EDGE);
        expect(tight.top).toBe(300 - GAP - tight.maxHeight);
    });

    it("keeps a wide list inside the viewport and at least as wide as its trigger", () => {
        const box = placeList(at(100, 900, 80), { width: 240, height: 100 }, view);
        expect(box.left).toBe(1000 - EDGE - 240);
        expect(box.minWidth).toBe(80);
        expect(placeList(at(100, -20), { width: 160, height: 100 }, view).left).toBe(EDGE);
    });
});

describe("keyboard helpers", () => {
    const items = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta", disabled: true }, { value: "c", label: "Bravo" }, { value: "d", label: "Delta" }];

    it("steps over disabled items and stops at the ends", () => {
        expect(stepIndex(items, 0, 1)).toBe(2);
        expect(stepIndex(items, 2, -1)).toBe(0);
        expect(stepIndex(items, 3, 1)).toBe(3);
        expect(stepIndex(items, 0, -1)).toBe(0);
    });

    it("finds the first and last enabled items", () => {
        expect(edgeIndex(items)).toBe(0);
        expect(edgeIndex(items, true)).toBe(3);
        expect(edgeIndex([{ disabled: true }])).toBe(-1);
    });

    it("opens on the chosen item, or the first enabled one", () => {
        expect(openIndex(items, "c")).toBe(2);
        expect(openIndex(items, "b")).toBe(0);
        expect(openIndex(items, "missing")).toBe(0);
    });

    it("matches typed prefixes, skipping disabled items and cycling on a repeated letter", () => {
        expect(matchIndex(items, 0, "b")).toBe(2);
        expect(matchIndex(items, 0, "de")).toBe(3);
        expect(matchIndex(items, -1, "a")).toBe(0);
        expect(matchIndex(items, 2, "bb")).toBe(2);
        expect(matchIndex(items, 3, "zz")).toBe(3);
        expect(matchIndex(items, 2, "")).toBe(2);
    });
});
