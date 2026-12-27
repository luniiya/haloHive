import { expect, it } from "vitest";

import { DIRECT_PROVIDERS, candidatePath, directMessages, directResult, linkRequest, readDirectLink } from "./directModel";

it("readDirectLink needs provider, machine, remote id and source", () => {
    const link = { providerId: "claude", machineId: "m", remoteSessionId: "r", source: { kind: "claudeConfig" } };
    expect(readDirectLink({ directSessionV1: { v: 1, ...link } })).toEqual(link);
    expect(readDirectLink({})).toBeNull();
    expect(readDirectLink({ directSessionV1: { ...link, source: null } })).toBeNull();
});

it("linkRequest carries title, path and times", () => {
    const req = linkRequest("m", DIRECT_PROVIDERS[0]!, { remoteSessionId: "r", title: "Fix", updatedAtMs: 5, createdAtMs: 1, details: { cwd: " /p " } });
    expect(req).toEqual({ machineId: "m", providerId: "claude", remoteSessionId: "r", titleHint: "Fix", sourceCreatedAtMs: 1, sourceUpdatedAtMs: 5, directoryHint: "/p", source: { kind: "claudeConfig" } });
    expect(linkRequest("m", DIRECT_PROVIDERS[1]!, { remoteSessionId: "r", title: "r", updatedAtMs: 5 })).not.toHaveProperty("titleHint");
    expect(candidatePath({ details: { path: "/x" } })).toBe("/x");
});

it("directMessages orders by time, drops repeats, wraps as plain", () => {
    const m = directMessages([
        { id: "b", createdAtMs: 2, raw: { role: "agent" } },
        { id: "a", createdAtMs: 1, raw: { role: "user" } },
        { id: "b", createdAtMs: 2, raw: { role: "agent" } },
    ]);
    expect(m).toEqual([
        { id: "a", seq: 1, content: { t: "plain", v: { role: "user" } } },
        { id: "b", seq: 2, content: { t: "plain", v: { role: "agent" } } },
    ]);
});

it("directResult throws the daemon error", () => {
    expect(directResult<{ ok: true; n: number }>({ ok: true, n: 1 }).n).toBe(1);
    expect(() => directResult({ ok: false, error: "machine_offline" })).toThrow("machine_offline");
    expect(() => directResult(null)).toThrow("failed");
});
