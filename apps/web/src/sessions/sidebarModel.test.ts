import { describe, expect, it } from "vitest";

import { sidebarCollapsed } from "./sidebarModel";

describe("sidebarCollapsed", () => {
    it("follows the saved choice on a wide window", () => {
        expect(sidebarCollapsed(false, false, true)).toBe(false);
        expect(sidebarCollapsed(true, false, false)).toBe(true);
    });

    it("collapses on a narrow window unless opened by hand there", () => {
        expect(sidebarCollapsed(false, true, false)).toBe(true);
        expect(sidebarCollapsed(true, true, true)).toBe(false);
    });

    it("never collapses on a phone, where the sidebar is the home list", () => {
        expect(sidebarCollapsed(true, false, false, true)).toBe(false);
    });
});
