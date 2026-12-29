import { describe, expect, it } from "vitest";

import type { MachineRow } from "@/api/machines";
import type { SessionRow } from "@/api/sessions";
import { probedModels, probeModelsRequest, decodeMachineBlob, detectedAgents, expandHome, machineList, recentFolders, shortenHome, spawnOutcome, spawnParams } from "./newSessionModel";

const b64 = (v: unknown) => btoa(JSON.stringify(v));
const machine = (id: string, over: Partial<MachineRow> & { meta?: unknown } = {}): MachineRow => ({
    id,
    metadata: b64({ t: "plain", v: over.meta ?? { host: id, platform: "linux", homeDir: "/home/a", happyCliVersion: "0.2.22" } }),
    metadataVersion: 1,
    daemonState: null,
    active: false,
    activeAt: 0,
    revokedAt: null,
    replacedByMachineId: null,
    ...over,
});

describe("machines", () => {
    it("decodes base64 plain envelopes and raw JSON", () => {
        expect(decodeMachineBlob(b64({ t: "plain", v: { host: "x" } }))).toEqual({ host: "x" });
        expect(decodeMachineBlob(JSON.stringify({ host: "y" }))).toEqual({ host: "y" });
        expect(decodeMachineBlob("%%%")).toEqual({});
        expect(decodeMachineBlob(null)).toEqual({});
    });

    it("lists online first, drops revoked and replaced", () => {
        const list = machineList([
            machine("old", { activeAt: 9 }),
            machine("on", { active: true, activeAt: 1 }),
            machine("gone", { revokedAt: 5 }),
            machine("swapped", { replacedByMachineId: "on" }),
            machine("older", { activeAt: 2 }),
        ]);
        expect(list.map((m) => m.id)).toEqual(["on", "old", "older"]);
        expect(list[0]).toMatchObject({ host: "on", homeDir: "/home/a", cliVersion: "0.2.22", online: true });
    });
});

it("recentFolders: this machine only, newest first, deduplicated", () => {
    const s = (id: string, machineId: string, path: string, at: number) =>
        ({ id, activeAt: at, updatedAt: 0, metadata: JSON.stringify({ machineId, path }) }) as unknown as SessionRow;
    expect(recentFolders([s("1", "m", "/a", 1), s("2", "m", "/b", 5), s("3", "x", "/c", 9), s("4", "m", "/a", 7)], "m")).toEqual(["/a", "/b"]);
});

it("recentFolders: chat folders are not offered as projects", () => {
    const s = (id: string, path: string, at: number) =>
        ({ id, activeAt: at, updatedAt: 0, metadata: JSON.stringify({ machineId: "m", path }) }) as unknown as SessionRow;
    expect(recentFolders([s("1", "/a", 1), s("2", "/home/user/.config/lmchattydata/chat-1", 9)], "m")).toEqual(["/a"]);
});

it("home expansion both ways", () => {
    expect(expandHome("~/proj ", "/home/a")).toBe("/home/a/proj");
    expect(expandHome("~", "/home/a")).toBe("/home/a");
    expect(expandHome("/srv", "/home/a")).toBe("/srv");
    expect(shortenHome("/home/a/proj", "/home/a")).toBe("~/proj");
    expect(shortenHome("/home/ab", "/home/a")).toBe("/home/ab");
});

it("detectedAgents keeps available CLIs, Claude first", () => {
    const res = {
        results: {
            "cli.codex": { ok: true, data: { available: true } },
            "cli.gemini": { ok: true, data: { available: false } },
            "cli.claude": { ok: true, data: { available: true } },
            "cli.qwen": { ok: false, error: { message: "x" } },
            "tool.tmux": { ok: true, data: { available: true } },
        },
    };
    expect(detectedAgents(res)).toEqual(["claude", "codex"]);
    expect(detectedAgents(null)).toEqual([]);
});

describe("spawn", () => {
    it("builds params with the first message", () => {
        const p = spawnParams({ directory: "/p", agentId: "claude", permissionMode: "safe-yolo", approveNewDirectory: false, nonce: "n1", firstInput: { text: "hi", localId: "l1", meta: {} }, now: 7 });
        expect(p).toEqual({
            type: "spawn-in-directory",
            directory: "/p",
            transcriptStorage: "persisted",
            approvedNewDirectoryCreation: false,
            backendTarget: { kind: "builtInAgent", agentId: "claude" },
            spawnNonce: "n1",
            permissionMode: "safe-yolo",
            permissionModeUpdatedAt: 7,
            pendingFirstInput: { text: "hi", localId: "l1", meta: {} },
        });
        expect(spawnParams({ directory: "/p", agentId: "codex", permissionMode: "default", approveNewDirectory: true, nonce: "n", firstInput: null, now: 1 })).not.toHaveProperty("pendingFirstInput");
    });

    it("passes the terminal host only when there is one", () => {
        const base = { directory: "/p", agentId: "claude", permissionMode: "default" as const, approveNewDirectory: false, nonce: "n", firstInput: null, now: 1 };
        expect(spawnParams({ ...base, terminal: { mode: "zellij" } }).terminal).toEqual({ mode: "zellij" });
        expect(spawnParams({ ...base, terminal: null })).not.toHaveProperty("terminal");
    });

    it("sends a picked profile's id and variables", () => {
        const base = { directory: "/p", agentId: "claude", permissionMode: "default" as const, approveNewDirectory: false, nonce: "n", firstInput: null, now: 1 };
        expect(spawnParams({ ...base, profile: { id: "deepseek", env: { A: "1" } } })).toMatchObject({ profileId: "deepseek", environmentVariables: { A: "1" } });
        expect(spawnParams({ ...base, profile: null })).not.toHaveProperty("profileId");
    });

    it("reads the daemon's answer", () => {
        expect(spawnOutcome({ type: "success", sessionId: "s1" })).toEqual({ kind: "started", sessionId: "s1" });
        expect(spawnOutcome({ type: "requestToApproveDirectoryCreation", directory: "/new" })).toEqual({ kind: "confirm-folder", directory: "/new" });
        expect(spawnOutcome({ type: "error", errorCode: "X", errorMessage: "no such agent" })).toEqual({ kind: "error", message: "no such agent" });
        expect(spawnOutcome({ type: "success" })).toEqual({ kind: "error", message: "" });
    });
});

it("discovers models in the selected backend, profile and working folder", () => {
    expect(probeModelsRequest("opencode", "/work", "demo")).toEqual({
        id: "cli.opencode", method: "probeModels",
        params: { cwd: "/work", profileId: "demo", backendTarget: { kind: "builtInAgent", agentId: "opencode" } },
    });
    const model = { id: "opencode/flash-free", name: "Flash" };
    const result = { availableModels: [null, model, { id: 1 }] };
    expect(probedModels({ ok: true, result })).toEqual({ models: [model], supportsFreeform: false });
    expect(probedModels({ ok: false, result })).toBeNull();
    expect(probedModels({ ok: true, result: { availableModels: [{ id: "default", name: "Default" }] } })).toBeNull();
});

it("spawns with the full model id and timestamp even without a prompt", () => {
    const modelId = "openrouter/deepseek/deepseek-v4.1-flash";
    expect(spawnParams({ agentId: "opencode", modelId, directory: "/work", permissionMode: "default", approveNewDirectory: false, firstInput: null, now: 7, nonce: "n" }))
        .toMatchObject({ modelId, modelUpdatedAt: 7 });
});
