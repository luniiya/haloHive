import { describe, expect, it } from "vitest";

import { resolveBugReportsFeature } from "./bugReportsFeature";

describe("resolveBugReportsFeature", () => {
    it("is off with no provider URL by default", () => {
        const result = resolveBugReportsFeature({} as NodeJS.ProcessEnv);
        expect(result.features?.bugReports?.enabled).toBe(false);
        expect(result.capabilities?.bugReports?.providerUrl).toBeFalsy();
    });

    it("turns on only for an explicitly configured provider", () => {
        const result = resolveBugReportsFeature({
            HALOHIVE_FEATURE_BUG_REPORTS__PROVIDER_URL: "https://reports.example.com",
        } as NodeJS.ProcessEnv);
        expect(result.features?.bugReports?.enabled).toBe(true);
    });
});
