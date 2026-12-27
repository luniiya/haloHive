import { describe, expect, it } from "vitest";

import {
    bindingState,
    draftOfServer,
    draftProblem,
    folderBindings,
    mcpSettings,
    serverFromDraft,
    serverReach,
    withBinding,
    withServerBindings,
    withServerDeleted,
    withServerSaved,
    withStrictMode,
    type McpServer,
    type ServerDraft,
} from "./mcpSettingsModel";

const draft = (over: Partial<ServerDraft> = {}): ServerDraft => ({ ...draftOfServer(null), name: "files", command: "npx", ...over });
let n = 0;
const nextId = () => `b${++n}`;

describe("settings record", () => {
    it("reads junk as empty and writes strict mode", () => {
        expect(mcpSettings({ mcpServersSettingsV1: "x" })).toEqual({ v: 1, strictMode: false, servers: [], bindings: [] });
        expect(mcpSettings(withStrictMode({}, true)).strictMode).toBe(true);
    });
});

describe("server form", () => {
    it("checks the name, the command or URL, and each header and env line", () => {
        const taken: McpServer[] = [serverFromDraft("a", draft(), null, 1)];
        expect(draftProblem(draft({ name: "Files" }), [], null)).toBe("nameInvalid");
        expect(draftProblem(draft({ name: "halohive" }), [], null)).toBe("nameReserved");
        expect(draftProblem(draft(), taken, null)).toBe("nameTaken");
        expect(draftProblem(draft(), taken, "a")).toBeNull();
        expect(draftProblem(draft({ command: " " }), [], null)).toBe("commandMissing");
        expect(draftProblem(draft({ transport: "http" }), [], null)).toBe("urlMissing");
        expect(draftProblem(draft({ transport: "http", url: "https://x", headers: "bad header: 1" }), [], null)).toBe("headerInvalid");
        expect(draftProblem(draft({ env: "lower=1" }), [], null)).toBe("envInvalid");
        expect(draftProblem(draft({ env: "TOKEN=a=b\n\nDEBUG=1" }), [], null)).toBeNull();
    });

    it("builds stdio and remote servers and round-trips the form", () => {
        const stdio = serverFromDraft("a", draft({ args: " -y \n\n@x/server ", env: "TOKEN = a=b" }), null, 5);
        expect(stdio).toEqual({ id: "a", name: "files", transport: "stdio", stdio: { command: "npx", args: ["-y", "@x/server"] }, env: { TOKEN: { t: "literal", v: "a=b" } }, createdAt: 5, updatedAt: 5 });
        expect(draftOfServer(stdio)).toMatchObject({ args: "-y\n@x/server", env: "TOKEN=a=b" });
        const remote = serverFromDraft("a", draft({ transport: "sse", url: " https://x ", headers: "Authorization: Bearer t" }), stdio, 9);
        expect(remote).toMatchObject({ transport: "sse", remote: { url: "https://x", headers: { Authorization: { t: "literal", v: "Bearer t" } } }, createdAt: 5, updatedAt: 9 });
        expect(remote).not.toHaveProperty("stdio");
    });

    it("keeps saved secrets the form can't show", () => {
        const prev: McpServer = { ...serverFromDraft("a", draft(), null, 1), env: { KEY: { t: "savedSecret", secretId: "s1" }, A: { t: "literal", v: "1" } } };
        expect(draftOfServer(prev).env).toBe("A=1");
        expect(serverFromDraft("a", draftOfServer(prev), prev, 2).env).toEqual(prev.env);
        expect(serverFromDraft("a", { ...draftOfServer(prev), env: "KEY=plain" }, prev, 2).env.KEY).toEqual({ t: "literal", v: "plain" });
    });
});

describe("where a server is on", () => {
    const base = withServerSaved({}, serverFromDraft("a", draft(), null, 1));

    it("adds, flips and removes a binding per target", () => {
        const all = { t: "allMachines" } as const;
        let s = withBinding(base, "a", all, true, 2, nextId);
        expect(bindingState(s, "a", all)).toBe(true);
        expect(serverReach(s, "a")).toEqual({ kind: "everywhere" });
        s = withBinding(s, "a", all, false, 3, nextId);
        expect(mcpSettings(s).bindings).toHaveLength(1);
        expect(bindingState(s, "a", all)).toBe(false);
        s = withBinding(s, "a", all, null, 4, nextId);
        expect(bindingState(s, "a", all)).toBeNull();
        expect(serverReach(s, "a")).toEqual({ kind: "off" });
    });

    it("tells machines and folders apart", () => {
        let s = withBinding(base, "a", { t: "machine", machineId: "m1" }, true, 2, nextId);
        s = withBinding(s, "a", { t: "workspace", machineId: "m1", workspaceRoot: "/w" }, false, 2, nextId);
        expect(bindingState(s, "a", { t: "machine", machineId: "m2" })).toBeNull();
        expect(folderBindings(s, "a").map((b) => b.target.workspaceRoot)).toEqual(["/w"]);
        expect(serverReach(s, "a")).toEqual({ kind: "some", count: 1 });
        expect(mcpSettings(withServerDeleted(s, "a"))).toMatchObject({ servers: [], bindings: [] });
    });
});

describe("saving a server with its places", () => {
    it("takes only that server's bindings from the edited copy", () => {
        const all = { t: "allMachines" } as const;
        const live = withBinding(withServerSaved({}, serverFromDraft("x", draft({ name: "other" }), null, 1)), "x", all, true, 1, nextId);
        const copy = withBinding(withBinding(live, "a", all, true, 2, nextId), "x", all, false, 2, nextId);
        const out = withServerBindings(live, "a", copy);
        expect(bindingState(out, "a", all)).toBe(true);
        expect(bindingState(out, "x", all)).toBe(true);
    });
});
