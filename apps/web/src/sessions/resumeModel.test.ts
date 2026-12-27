import { describe, expect, it } from "vitest";

import { resumeError, resumePlan } from "./resumeModel";

const meta = { flavor: "claude", machineId: "m1", path: "/home/dev/proj", claudeSessionId: "abc" };

describe("resumePlan", () => {
    it("builds a resume request from the saved agent session id", () => {
        expect(resumePlan("s1", meta)).toEqual({
            kind: "resumable",
            machineId: "m1",
            params: { type: "resume-session", sessionId: "s1", directory: "/home/dev/proj", backendTarget: { kind: "builtInAgent", agentId: "claude" }, resume: "abc" },
        });
    });

    it("uses the field of the session's own agent", () => {
        expect(resumePlan("s1", { ...meta, flavor: "codex" }).kind).toBe("not-resumable");
        expect(resumePlan("s1", { ...meta, flavor: "codex", codexSessionId: "x" }).kind).toBe("resumable");
    });

    it("is not resumable without an agent id, machine or folder", () => {
        expect(resumePlan("s1", { ...meta, claudeSessionId: " " }).kind).toBe("not-resumable");
        expect(resumePlan("s1", { ...meta, machineId: undefined }).kind).toBe("not-resumable");
        expect(resumePlan("s1", { ...meta, path: "" }).kind).toBe("not-resumable");
        expect(resumePlan("s1", { ...meta, flavor: "acp:mine", "acp:mineSessionId": "x" }).kind).toBe("not-resumable");
    });
});

describe("resumeError", () => {
    it("is null on success and the message otherwise", () => {
        expect(resumeError({ type: "success", sessionId: "s1" })).toBeNull();
        expect(resumeError({ type: "error", errorMessage: "boom" })).toBe("boom");
        expect(resumeError(undefined)).toBe("");
    });
});
