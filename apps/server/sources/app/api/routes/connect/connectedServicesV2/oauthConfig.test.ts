import { afterEach, expect, it, vi } from "vitest";
import { resolveAgyOauthClientSecret, resolveGeminiOauthClientSecret } from "./oauthConfig";

afterEach(() => { vi.unstubAllEnvs(); });

it("reads provider secrets from the environment without embedded defaults", () => {
    vi.stubEnv("HALOHIVE_CONNECTED_SERVICES_AGY_OAUTH_CLIENT_SECRET", undefined);
    expect(resolveAgyOauthClientSecret()).toBe("");
    expect(resolveGeminiOauthClientSecret({})).toBe("");
    vi.stubEnv("HALOHIVE_CONNECTED_SERVICES_AGY_OAUTH_CLIENT_SECRET", " fixture ");
    expect(resolveAgyOauthClientSecret()).toBe("fixture");
    expect(resolveGeminiOauthClientSecret({ HALOHIVE_CONNECTED_SERVICES_GEMINI_OAUTH_CLIENT_SECRET: " other " })).toBe("other");
});
