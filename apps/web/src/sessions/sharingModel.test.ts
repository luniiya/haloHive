import { expect, it } from "vitest";

import { createShareRequest, newShareToken, shareState, shareUrl, tokenFromPath, usesText } from "./sharingModel";

it("newShareToken is 64 hex chars", () => {
    expect(newShareToken((n) => new Uint8Array(n).fill(171))).toBe("ab".repeat(32));
    expect(newShareToken()).toMatch(/^[0-9a-f]{64}$/);
});

it("shareUrl and tokenFromPath round-trip", () => {
    expect(shareUrl("https://ai.example/", "abc")).toBe("https://ai.example/share/abc");
    expect(tokenFromPath("/share/abc")).toBe("abc");
    expect(tokenFromPath("/s/abc")).toBeNull();
});

it("createShareRequest leaves out never-expiring and unlimited", () => {
    expect(createShareRequest({ token: "t", days: 0, maxUses: null, consent: false, now: 0 })).toEqual({ token: "t", isConsentRequired: false });
    expect(createShareRequest({ token: "t", days: 7, maxUses: 5, consent: true, now: 1000 })).toEqual({ token: "t", expiresAt: 1000 + 7 * 86_400_000, maxUses: 5, isConsentRequired: true });
});

it("shareState and usesText", () => {
    expect(shareState({ expiresAt: null, maxUses: null, useCount: 9 }, 5)).toBe("live");
    expect(shareState({ expiresAt: 5, maxUses: null, useCount: 0 }, 5)).toBe("expired");
    expect(shareState({ expiresAt: null, maxUses: 2, useCount: 2 }, 5)).toBe("used-up");
    expect(usesText({ maxUses: null, useCount: 3 })).toBe("3");
    expect(usesText({ maxUses: 10, useCount: 3 })).toBe("3 / 10");
});
