import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { NARROW } from "@/sessions/sidebarModel";
import { PHONE } from "./useMediaQuery";

describe("phone breakpoint", () => {
    const limit = Number(/max-width: (\d+)px/.exec(PHONE)![1]);

    it("covers phones but not a window tiled beside another on a laptop", () => {
        expect(limit).toBeGreaterThanOrEqual(440);
        expect(limit).toBeLessThan(700);
    });

    it("is the same in the styles and where the narrow desktop layout starts", () => {
        expect(NARROW).toContain(`(min-width: ${limit + 1}px)`);
        const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
        const widths = [...css.matchAll(/@media[^{]*\((max|min)-width: (\d+)px\)/g)].map((m) => `${m[1]} ${m[2]}`);
        // 520: small dialogs only
        expect([...new Set(widths)].sort()).toEqual(["max 520", `max ${limit}`, `min ${limit + 1}`]);
    });
});
