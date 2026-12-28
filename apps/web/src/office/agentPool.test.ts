import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/api/http", () => ({ api, ApiError: class extends Error {} }));

import { loadPool, poolSignature, savePool } from "./agentPool";
import type { Agent } from "./agentsModel";

const rester: Agent = { id: "codex-1", harness: "codex", sessionId: null, lastSessionId: "s", seatId: "sofa:0", lastWorkedAt: 1 };

describe("agent pool", () => {
    beforeEach(() => vi.resetAllMocks());

    it("saves over the current version and reads it back", async () => {
        api.mockResolvedValueOnce({ value: "", version: 3 }).mockResolvedValueOnce({});
        await savePool([rester]);
        const sent = api.mock.calls[1]![1].body.mutations[0];
        expect(sent).toMatchObject({ key: "hive-agents", version: 3 });

        api.mockResolvedValueOnce({ value: sent.value, version: 4 });
        expect(await loadPool()).toEqual([rester]);
    });

    it("keeps the caller's agents when nothing can be loaded", async () => {
        api.mockRejectedValue(new Error("offline"));
        expect(await loadPool()).toBeNull();
    });

    it("recognizes an explicitly emptied office", async () => {
        api.mockResolvedValueOnce({ value: btoa("[]"), version: 5 });
        expect(await loadPool()).toEqual([]);
    });

    it("syncs rest deadlines but ignores ticks while working", () => {
        const worker = { ...rester, sessionId: "s" };
        expect(poolSignature([{ ...worker, lastWorkedAt: 99 }])).toBe(poolSignature([worker]));
        expect(poolSignature([{ ...rester, lastWorkedAt: 99 }])).not.toBe(poolSignature([rester]));
        expect(poolSignature([{ ...rester, look: "deepseek" }])).not.toBe(poolSignature([rester]));
        expect(poolSignature([{ ...rester, sessionId: "s" }])).not.toBe(poolSignature([rester]));
    });
});
