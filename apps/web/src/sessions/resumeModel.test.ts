import { describe, expect, it } from "vitest";

import { chatTargetPath, resumeError, resumePlan } from "./resumeModel";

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

describe("closed chat", () => {
    const chat = { ...meta, path: "~/.config/lmchattydata/deadbeef" };

    it("keeps the workspace under the selected machine's home", () => {
        expect(chatTargetPath("~/.config/lmchattydata/work/ideas", "C:\\Users\\user"))
            .toBe("C:\\Users\\user\\.config\\lmchattydata\\work\\ideas");
        expect(chatTargetPath(chat.path, null)).toBe(chat.path);
    });

    it("uses only provider IDs from the target machine", () => {
        expect(resumePlan("s", chat, "claude", undefined, "m2")).not.toHaveProperty("params.resume");
        expect(resumePlan("s", chat, "claude", "local", "m2")).toMatchObject({ machineId: "m2", params: { resume: "local" } });
    });

    it.each(["gemini", "kimi", "agy", "opencode"])("attaches %s without forwarding the Claude ID", (agentId) => {
        expect(resumePlan("s", chat, agentId)).toEqual({
            kind: "resumable", machineId: "m1",
            params: { type: "resume-session", sessionId: "s", directory: chat.path, backendTarget: { kind: "builtInAgent", agentId } },
        });
    });

    it("restores only the selected provider's context and keeps coding sessions locked", () => {
        expect(resumePlan("s", { ...chat, codexSessionId: "c" }, "codex")).toMatchObject({ params: { resume: "c" } });
        expect(resumePlan("s", meta, "codex")).toMatchObject({ params: { resume: "abc", backendTarget: { agentId: "claude" } } });
    });
});
