import { describe, expect, it } from "vitest";

import { resolveAuthFeature } from "./authFeature";

describe("resolveAuthFeature", () => {
    it("advertises no legacy login methods or identity providers", () => {
        const payload = resolveAuthFeature({ HALOHIVE_FEATURE_AUTH_MTLS__ENABLED: "1" });
        const auth = payload.capabilities?.auth;
        expect(auth?.methods).toEqual([]);
        expect(auth?.providers).toEqual({});
        expect(auth?.signup?.methods).toEqual([]);
        expect(payload.features?.auth?.login?.keyChallenge?.enabled).toBe(false);
        expect(payload.features?.auth?.mtls?.enabled).toBe(false);
    });
});
