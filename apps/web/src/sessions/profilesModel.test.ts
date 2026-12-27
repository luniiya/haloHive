import { describe, expect, it } from "vitest";

import {
    BUILT_IN_PROFILES,
    customProfiles,
    draftOf,
    keyFor,
    parseDraft,
    profileChoices,
    savedKeys,
    sessionEnv,
    withKeyDeleted,
    withKeyFor,
    withKeySaved,
    withProfileDeleted,
    withProfileEnabled,
    withProfileSaved,
} from "./profilesModel";

const deepseek = BUILT_IN_PROFILES.find((p) => p.id === "deepseek")!;

describe("profiles", () => {
    it("offers enabled profiles for the agent and stores only overrides", () => {
        expect(profileChoices({}, "claude").map((p) => p.id)).toEqual(["anthropic", "deepseek", "zai", "minimax", "minimax-cn"]);
        const off = withProfileEnabled({}, deepseek, false);
        expect(off.profileEnabledById).toEqual({ deepseek: false });
        expect(profileChoices(off, "claude").map((p) => p.id)).not.toContain("deepseek");
        expect(withProfileEnabled(off, deepseek, true).profileEnabledById).toEqual({});
    });

    it("parses the env form: comments, duplicates, bad lines and key names", () => {
        expect(parseDraft({ name: "x", agent: "claude", env: "# c\nA=1\n\nA=2=3\nB=", keys: "K1, K2 K1" })).toEqual({
            env: [
                { name: "A", value: "2=3" },
                { name: "B", value: "" },
            ],
            keys: ["K1", "K2"],
            problem: null,
        });
        expect(parseDraft({ name: " ", agent: "claude", env: "", keys: "" }).problem).toBe("name");
        expect(parseDraft({ name: "x", agent: "claude", env: "nope", keys: "" }).problem).toBe("envLine");
        expect(parseDraft({ name: "x", agent: "claude", env: "lower=1", keys: "" }).problem).toBe("envName");
        expect(parseDraft({ name: "x", agent: "claude", env: "", keys: "bad-key" })).toMatchObject({ problem: "keyName", line: "bad-key" });
    });

    it("saves a custom profile in hh's shape and keeps unknown fields", () => {
        const s = withProfileSaved({ profiles: [{ id: "p1", name: "old", extra: 1, createdAt: 5, envVarRequirements: [{ name: "PROJ", kind: "config", required: true }] }] }, "p1", { name: " Mine ", agent: "codex", env: "OPENAI_BASE_URL=http://x", keys: "OPENAI_API_KEY" }, 9);
        expect((s.profiles as unknown[])[0]).toMatchObject({
            id: "p1",
            name: "Mine",
            extra: 1,
            createdAt: 5,
            updatedAt: 9,
            isBuiltIn: false,
            defaultBackendTargetKey: "agent:codex",
            compatibilityByTargetKey: { "agent:codex": true },
            environmentVariables: [{ name: "OPENAI_BASE_URL", value: "http://x" }],
            envVarRequirements: [
                { name: "PROJ", kind: "config", required: true },
                { name: "OPENAI_API_KEY", kind: "secret", required: true },
            ],
        });
        expect(customProfiles(s)[0]).toMatchObject({ agent: "codex", builtIn: false });
        expect(withProfileSaved({}, "p2", { name: "", agent: "claude", env: "", keys: "" }, 1)).toEqual({});
    });

    it("drafts a copy from a built-in", () => {
        expect(draftOf(deepseek)).toMatchObject({ name: "DeepSeek (Reasoner) copy", agent: "claude", keys: "DEEPSEEK_AUTH_TOKEN" });
        expect(draftOf(deepseek).env.split("\n")[0]).toBe("ANTHROPIC_BASE_URL=${DEEPSEEK_BASE_URL:-https://api.deepseek.com/anthropic}");
    });

    it("deletes a profile with its overrides and links", () => {
        const s = withProfileDeleted({ profiles: [{ id: "p1", name: "a" }], profileEnabledById: { p1: false }, secretBindingsByProfileId: { p1: { A: "k" }, p2: { B: "k" } } }, "p1");
        expect(s).toEqual({ profiles: [], profileEnabledById: {}, secretBindingsByProfileId: { p2: { B: "k" } } });
    });
});

describe("saved keys", () => {
    it("adds, renames keeping the value, and needs a value when new", () => {
        const s = withKeySaved({}, { id: "k1", name: "DeepSeek", kind: "apiKey" }, " sk-1 ", 3);
        expect(s.secrets).toEqual([{ id: "k1", name: "DeepSeek", kind: "apiKey", encryptedValue: { _isSecretValue: true, value: "sk-1" }, createdAt: 3, updatedAt: 3 }]);
        const renamed = withKeySaved(s, { id: "k1", name: "DS", kind: "token" }, null, 4);
        expect((renamed.secrets as unknown[])[0]).toMatchObject({ name: "DS", kind: "token", createdAt: 3, updatedAt: 4, encryptedValue: { value: "sk-1" } });
        expect(withKeySaved({}, { id: "k2", name: "x", kind: "apiKey" }, null, 1)).toEqual({});
        expect(savedKeys({ secrets: [{ id: "old", name: "sealed", encryptedValue: { _isSecretValue: true, encryptedValue: { c: "x" } } }] })[0]).toMatchObject({ readable: false, kind: "apiKey" });
    });

    it("links keys to profile variables and fills them into the session env", () => {
        let s = withKeySaved({}, { id: "k1", name: "DS", kind: "apiKey" }, "sk-1", 1);
        expect(sessionEnv(s, deepseek).fromMachine).toEqual(["DEEPSEEK_AUTH_TOKEN"]);
        s = withKeyFor(s, "deepseek", "DEEPSEEK_AUTH_TOKEN", "k1");
        expect(keyFor(s, "deepseek", "DEEPSEEK_AUTH_TOKEN")).toBe("k1");
        const { env, fromMachine } = sessionEnv(s, deepseek);
        expect(fromMachine).toEqual([]);
        expect(env.DEEPSEEK_AUTH_TOKEN).toBe("sk-1");
        expect(env.ANTHROPIC_AUTH_TOKEN).toBe("${DEEPSEEK_AUTH_TOKEN}");
        expect(withKeyFor(s, "deepseek", "DEEPSEEK_AUTH_TOKEN", null).secretBindingsByProfileId).toEqual({});
    });

    it("deleting a key removes its links", () => {
        const s = withKeyDeleted({ secrets: [{ id: "k1", name: "a" }], secretBindingsByProfileId: { p: { A: "k1", B: "k2" }, q: { C: "k1" } } }, "k1");
        expect(s).toEqual({ secrets: [], secretBindingsByProfileId: { p: { B: "k2" } } });
    });
});
