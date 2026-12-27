import { describe, expect, it } from "vitest";

import { resolveVoiceFeature } from "./voiceFeature";

describe("resolveVoiceFeature", () => {
    it("needs only the owner's ElevenLabs config, no subscription service", () => {
        const result = resolveVoiceFeature({
            NODE_ENV: "production",
            ELEVENLABS_API_KEY: "key",
            ELEVENLABS_AGENT_ID: "agent",
        } as NodeJS.ProcessEnv);
        expect(result.capabilities?.voice?.configured).toBe(true);
    });

    it("is not configured without ElevenLabs config", () => {
        const result = resolveVoiceFeature({ NODE_ENV: "production" } as NodeJS.ProcessEnv);
        expect(result.capabilities?.voice?.configured).toBe(false);
    });
});
