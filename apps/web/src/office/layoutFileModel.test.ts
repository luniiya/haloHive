import { describe, expect, it } from "vitest";

import { layoutFileName, layoutFileText, readLayoutFile } from "./layoutFileModel";
import { defaultLayout } from "./officeModel";

describe("layout files", () => {
    it("round-trips a layout and its style", () => {
        const l = defaultLayout();
        expect(readLayoutFile(layoutFileText(l, "pixel"))).toEqual({ layout: l, style: "pixel" });
    });

    it("takes a bare layout too, without a style", () => {
        const l = defaultLayout();
        expect(readLayoutFile(JSON.stringify(l))).toEqual({ layout: l, style: null });
    });

    it("rejects junk", () => {
        expect(readLayoutFile("not json")).toBeNull();
        expect(readLayoutFile("[1,2]")).toBeNull();
        expect(readLayoutFile(JSON.stringify({ kind: "halohive-hive", layout: { cols: 2 } }))).toBeNull();
    });

    it("names exports by date", () => {
        expect(layoutFileName(new Date("2026-11-28T10:00:00Z"))).toBe("hive-2026-11-28.json");
    });
});
