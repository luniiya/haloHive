import { describe, expect, it } from "vitest";

import { motionKeyframes, navMotion, routeDepth } from "./motionModel";

describe("routeDepth", () => {
    it("counts levels, a session id is not one", () => {
        expect(routeDepth("/")).toBe(0);
        expect(routeDepth("/s/abc")).toBe(1);
        expect(routeDepth("/settings")).toBe(1);
        expect(routeDepth("/settings/account")).toBe(2);
        expect(routeDepth("/automations/x/edit")).toBe(3);
    });
});

describe("navMotion", () => {
    it("does nothing when the path is the same", () => {
        expect(navMotion("/s/a", "/s/a", true)).toBeNull();
        expect(navMotion("/s/a", "/s/a", false)).toBeNull();
    });
    it("always fades on desktop", () => {
        expect(navMotion("/", "/s/a", false)).toBe("fade");
        expect(navMotion("/settings/account", "/", false)).toBe("fade");
    });
    it("pushes deeper and pops back up on phone", () => {
        expect(navMotion("/", "/s/a", true)).toBe("push");
        expect(navMotion("/settings", "/settings/account", true)).toBe("push");
        expect(navMotion("/s/a", "/", true)).toBe("pop");
        expect(navMotion("/settings/account", "/settings", true)).toBe("pop");
    });
    it("fades a sideways jump on phone", () => {
        expect(navMotion("/s/a", "/s/b", true)).toBe("fade");
        expect(navMotion("/archived", "/new", true)).toBe("fade");
    });
    it("switches between the nav's places on phone like a tab, with no slide", () => {
        expect(navMotion("/inbox", "/settings", true)).toBeNull();
        expect(navMotion("/", "/hive", true)).toBeNull();
        expect(navMotion("/", "/machines", true)).toBe("push"); // opened from a bubble at home, not a tab
        expect(navMotion("/settings", "/", true)).toBeNull();
        expect(navMotion("/settings", "/settings/account", true)).toBe("push");
    });
});

describe("motionKeyframes", () => {
    it("ends every motion in place and fully visible", () => {
        for (const m of ["push", "pop", "fade"] as const) {
            const { frames, options } = motionKeyframes(m);
            expect(frames.at(-1)).toEqual({ translate: "0 0", opacity: 1 });
            expect(Number(options.duration)).toBeLessThanOrEqual(300);
        }
    });
});
