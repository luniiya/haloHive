import { describe, expect, it } from "vitest";

import { defaultLayout } from "./officeModel";
import { officeLayout, officeStyleId, withOfficeLayout, withOfficeStyle } from "./officeSettingsModel";

describe("office settings", () => {
    it("keep any pack id, also one this device does not have", () => {
        expect(officeStyleId(withOfficeStyle({}, "somebody-elses-pack"))).toBe("somebody-elses-pack");
        expect(officeStyleId({})).toBeNull();
    });

    it("show the user's own room, else the pack's, else the default one", () => {
        const own = { ...defaultLayout(), items: [] };
        const packs = { ...defaultLayout(), items: defaultLayout().items.slice(0, 1) };
        expect(officeLayout(withOfficeLayout({}, own), packs).items).toEqual([]);
        expect(officeLayout({}, packs)).toBe(packs);
        expect(officeLayout({}, null)).toEqual(defaultLayout());
    });
});
