import { describe, expect, it } from "vitest";

import { formatUserCode, normalizeUserCode } from "./device";

describe("user codes", () => {
    it("normalizes spaces, dashes and case", () => {
        expect(normalizeUserCode(" abcd-efgh ")).toBe("ABCDEFGH");
        expect(normalizeUserCode("ab cd ef gh")).toBe("ABCDEFGH");
    });

    it("formats as 4-4", () => {
        expect(formatUserCode("abcdefgh")).toBe("ABCD-EFGH");
        expect(formatUserCode("abc")).toBe("ABC");
    });
});
