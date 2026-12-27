import { describe, expect, it } from "vitest";

import { textMatches } from "@/sessions/searchModel";
import { sessionsSearchTexts } from "./SessionsSettings";

describe("sessionsSearchTexts", () => {
    it("finds the suggested replies switch by the word people use for it", () => {
        expect(textMatches("options", sessionsSearchTexts())).toBe(true);
        expect(textMatches("quick replies", sessionsSearchTexts())).toBe(true);
        expect(textMatches("suggested", sessionsSearchTexts())).toBe(true);
        expect(textMatches("projects", sessionsSearchTexts())).toBe(true);
    });
});
