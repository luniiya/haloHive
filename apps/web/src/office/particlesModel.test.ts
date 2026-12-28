import { describe, expect, it } from "vitest";

import { addPuff, lastToolCall, PUFF_MS, puffAt, toolLabel, wroteRecently, zzzAt } from "./particlesModel";

describe("toolLabel", () => {
    it("names the verb and the file it works on", () => {
        expect(toolLabel("Edit", { file_path: "/home/a/src/main.go" })).toBe("EDIT main.go");
        expect(toolLabel("Read", { file_path: "README.md" })).toBe("READ README.md");
        expect(toolLabel("Bash", { command: "yarn test --watch" })).toBe("RUN yarn");
        expect(toolLabel("Grep", { pattern: "useStore" })).toBe("SEARCH useStore");
    });

    it("strips MCP prefixes and falls back to the tool name", () => {
        expect(toolLabel("mcp__halo-web-link__hwl_click", {})).toBe("WEB");
        expect(toolLabel("Frobnicate", {})).toBe("FROBNICATE");
    });

    it("names calls to other agents instead of the raw tool", () => {
        expect(toolLabel("mcp__halohive__session_message_send", { sessionId: "s2", message: "hi" })).toBe("MESSAGE");
        expect(toolLabel("mcp__halohive__action_execute", { actionId: "session.spawn_new", input: {} })).toBe("SPAWN");
        expect(toolLabel("mcp__halohive__session_status_get", { sessionId: "s2" })).toBe("CHECK");
        expect(toolLabel("mcp__halohive__session_stop", { sessionId: "s2" })).toBe("STOP");
    });

    it("keeps long targets short", () => {
        expect(toolLabel("Write", { file_path: "a/averyveryverylongfilename.tsx" }).length).toBeLessThanOrEqual(6 + 18);
    });
});

describe("lastToolCall", () => {
    it("finds the last tool call in an ACP message", () => {
        const content = { t: "plain", v: { role: "agent", content: { type: "acp", provider: "claude", data: { type: "tool-call", callId: "c1", name: "Edit", input: { file_path: "x/app.ts" } } } } };
        expect(lastToolCall("m1", 1, content)).toEqual({ key: "c1", label: "EDIT app.ts" });
    });

    it("is null for plain text", () => {
        expect(lastToolCall("m1", 1, { t: "plain", v: { role: "user", content: { type: "text", text: "hi" } } })).toBeNull();
    });
});

describe("addPuff", () => {
    it("adds each call once and keeps the newest few", () => {
        let p = addPuff(undefined, { key: "a", label: "A" }, 1);
        p = addPuff(p, { key: "a", label: "A" }, 2);
        expect(p).toHaveLength(1);
        for (const k of ["b", "c", "d"]) p = addPuff(p, { key: k, label: k }, 3);
        expect(p.map((x) => x.key)).toEqual(["b", "c", "d"]);
    });
});

describe("motion", () => {
    it("a puff rises, fades in and out, then is gone", () => {
        expect(puffAt(0)!.alpha).toBe(0);
        expect(puffAt(PUFF_MS / 2)!.alpha).toBe(1);
        expect(puffAt(PUFF_MS * 0.9)!.dy).toBeLessThan(puffAt(PUFF_MS * 0.2)!.dy);
        expect(puffAt(PUFF_MS)).toBeNull();
    });

    it("three z's at different heights", () => {
        const z = zzzAt(1000);
        expect(z).toHaveLength(3);
        expect(new Set(z.map((x) => x.dy.toFixed(2))).size).toBe(3);
    });
});

describe("wroteRecently", () => {
    const at = 10_000;
    const mk = (label: string, t = at) => ({ s1: [{ key: "k", label, at: t }] });
    it("is true shortly after a write or edit and false for other calls or once it is old", () => {
        expect(wroteRecently(mk("WRITE a.md"), at + 1000, 4000)).toBe(true);
        expect(wroteRecently(mk("EDIT a.md"), at + 1000, 4000)).toBe(true);
        expect(wroteRecently(mk("READ a.md"), at + 1000, 4000)).toBe(false);
        expect(wroteRecently(mk("WRITE a.md"), at + 5000, 4000)).toBe(false);
        expect(wroteRecently({}, at, 4000)).toBe(false);
    });
});
