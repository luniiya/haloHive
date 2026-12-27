import { describe, expect, it } from "vitest";

import { infoRows, resumeCommand, sessionActions, setupQuery, withSummary } from "./sessionActionsModel";

describe("sessionActions", () => {
    it("offers stop and archive on a running session, not delete", () => {
        expect(sessionActions({ active: true, archivedAt: null })).toEqual(["rename", "pin", "tags", "folder", "info", "share", "stop", "archive"]);
    });
    it("offers delete once stopped, and unarchive when archived", () => {
        expect(sessionActions({ active: false, archivedAt: null })).toEqual(["rename", "pin", "tags", "folder", "info", "share", "archive", "delete"]);
        expect(sessionActions({ active: false, archivedAt: null }, true)[1]).toBe("unpin");
        expect(sessionActions({ active: false, archivedAt: 5 })).toEqual(["rename", "info", "share", "unarchive", "delete"]);
    });
});

describe("withSummary", () => {
    it("trims and collapses the name, and stamps it", () => {
        expect(withSummary({ path: "/x" }, "  fix   the  bug ", 9)).toEqual({ path: "/x", summary: { text: "fix the bug", updatedAt: 9 } });
    });
    it("clears the title on an empty name", () => {
        expect(withSummary({ path: "/x", summary: { text: "a" } }, "   ", 9)).toEqual({ path: "/x" });
    });
});

it("resumeCommand", () => expect(resumeCommand("abc")).toBe("hh resume abc"));

describe("infoRows", () => {
    const row = { id: "s1", createdAt: 1, activeAt: 5, updatedAt: 3 };
    it("lists reported facts with the path relative to home", () => {
        const rows = infoRows(row, { path: "/home/a/proj", homeDir: "/home/a", host: "devbox", os: "linux", flavor: "claude", version: "0.2.0", hostPid: 42 });
        expect(rows.map((r) => [r.field, r.value])).toEqual([
            ["sessionId", "s1"],
            ["path", "~/proj"],
            ["host", "devbox"],
            ["os", "linux"],
            ["agent", "claude"],
            ["cliVersion", "0.2.0"],
            ["processId", 42],
            ["created", 1],
            ["lastActive", 5],
        ]);
    });
    it("skips what the session never reported", () => {
        expect(infoRows(row, { path: "/srv/x", homeDir: "/home/a" }).map((r) => r.field)).toEqual(["sessionId", "path", "created", "lastActive"]);
    });
});

it("setupQuery carries machine, folder (as ~/...) and agent", () => {
    expect(setupQuery({ machineId: "m1", path: "/home/a/p q", homeDir: "/home/a", flavor: "codex" })).toBe("machine=m1&folder=%7E%2Fp+q&agent=codex");
    expect(setupQuery({ machineId: "m1" })).toBe("machine=m1");
    expect(setupQuery({ path: "/x" })).toBeNull();
});
