import { describe, expect, it } from "vitest";

import { wheelIntent, wheelSorter, type WheelLike } from "./wheelModel";

const ev = (p: Partial<WheelLike>): WheelLike => ({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 0, timeStamp: 0, ...p });

describe("wheelIntent", () => {
    it("zooms on a trackpad pinch (ctrlKey)", () => {
        expect(wheelIntent(ev({ ctrlKey: true, deltaY: 3.2 }), null)).toBe("zoom");
    });

    it("zooms on a mouse wheel: lines (Firefox), a 120 notch, or a big whole pixel step", () => {
        expect(wheelIntent(ev({ deltaMode: 1, deltaY: 3 }), null)).toBe("zoom");
        expect(wheelIntent(ev({ deltaY: 100, wheelDeltaY: -120 }), null)).toBe("zoom");
        expect(wheelIntent(ev({ deltaY: 100 }), null)).toBe("zoom");
    });

    it("pans on a two-finger trackpad slide", () => {
        expect(wheelIntent(ev({ deltaY: 4.5 }), null)).toBe("pan");
        expect(wheelIntent(ev({ deltaY: 12 }), null)).toBe("pan");
        expect(wheelIntent(ev({ deltaX: 30, deltaY: 120 }), null)).toBe("pan");
    });

    it("keeps panning through one slide, even a fast straight one", () => {
        const sort = wheelSorter();
        expect(sort(ev({ deltaX: 2, deltaY: 3, timeStamp: 0 }))).toBe("pan");
        expect(sort(ev({ deltaY: 80, timeStamp: 16 }))).toBe("pan");
        expect(sort(ev({ deltaY: 80, timeStamp: 1000 }))).toBe("zoom");
    });

    it("a pinch inside a slide still zooms", () => {
        const sort = wheelSorter();
        sort(ev({ deltaY: 3, timeStamp: 0 }));
        expect(sort(ev({ ctrlKey: true, deltaY: 3, timeStamp: 10 }))).toBe("zoom");
    });
});
