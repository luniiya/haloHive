import { describe, expect, it } from "vitest";

import { viewportBox } from "./viewportModel";

describe("viewportBox", () => {
    it("follows the visible height and pan offset", () => {
        expect(viewportBox({ height: 480, offsetTop: 0, scale: 1 })).toEqual({ top: 0, height: 480 });
        expect(viewportBox({ height: 480, offsetTop: 120, scale: 1 })).toEqual({ top: 120, height: 480 });
    });
    it("never goes above the page (rubber band)", () => expect(viewportBox({ height: 480, offsetTop: -30, scale: 1 })?.top).toBe(0));
    it("leaves the shell alone while pinch-zoomed or without a height", () => {
        expect(viewportBox({ height: 300, offsetTop: 200, scale: 2 })).toBeNull();
        expect(viewportBox({ height: 0, offsetTop: 0, scale: 1 })).toBeNull();
    });
});
