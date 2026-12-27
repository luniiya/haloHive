import { expect, it } from "vitest";

import type { OrgSnapshot } from "@/api/organization";
import type { SessionRow } from "@/api/sessions";
import { displayText, groupSessions, matchesQuery, newOrgId, orgIndex, parseLabels, tagLabels, railSessions } from "./organizationModel";

const row = (id: string, at: number, meta: object, extra: Partial<SessionRow> = {}) => ({ id, updatedAt: at, meaningfulActivityAt: at, active: false, archivedAt: null, metadata: JSON.stringify(meta), ...extra }) as SessionRow;
const env = (v: object) => ({ t: "plain" as const, v });
const snap: OrgSnapshot = {
    version: 1,
    pins: [{ sessionId: "b", sortKey: null, pinnedAt: 1 }],
    folders: [
        { folderId: "f1", folderKey: "f1", parentFolderId: null, parentFolderKey: null, sortKey: null, display: env({ name: "Work" }), archivedAt: null, createdAt: 0, updatedAt: 0 },
        { folderId: "f2", folderKey: "f2", parentFolderId: null, parentFolderKey: null, sortKey: null, display: { t: "encrypted", c: "x" }, archivedAt: null, createdAt: 0, updatedAt: 0 },
        { folderId: "gone", folderKey: "gone", parentFolderId: null, parentFolderKey: null, sortKey: null, display: null, archivedAt: 5, createdAt: 0, updatedAt: 0 },
    ],
    folderAssignments: [
        { sessionId: "a", folderId: "f1" },
        { sessionId: "b", folderId: "f1" },
        { sessionId: "c", folderId: "gone" },
    ],
    tags: [{ tagId: "t1", tagKey: "t1", sortKey: null, display: env({ label: "Bug" }), archivedAt: null, createdAt: 0, updatedAt: 0 }],
    tagAssignments: [{ sessionId: "c", tagIds: ["t1", "missing"] }],
};
const rows = [row("a", 3, { summary: { text: "Fix login" }, path: "/h/app" }), row("b", 2, { path: "/h/pinned" }), row("c", 1, { summary: { text: "Café notes" }, host: "box" })];

it("orgIndex drops archived folders and unknown tags", () => {
    const idx = orgIndex(snap);
    expect(idx.folders).toEqual([
        { id: "f2", name: "f2" },
        { id: "f1", name: "Work" },
    ]);
    expect(idx.folderOf.has("c")).toBe(false);
    expect(tagLabels(idx, "c")).toEqual(["Bug"]);
    expect(orgIndex(null).folders).toEqual([]);
});

it("groupSessions: pinned, folders, rest; search filters and hides empty folders", () => {
    const idx = orgIndex(snap);
    const g = groupSessions(rows, idx);
    expect(g.pinned.map((r) => r.id)).toEqual(["b"]);
    expect(g.folders.map((f) => [f.folder.id, f.rows.map((r) => r.id)])).toEqual([
        ["f2", []],
        ["f1", ["a"]],
    ]);
    expect(g.rest.map((r) => r.id)).toEqual(["c"]);
    const s = groupSessions(rows, idx, "cafe BUG");
    expect([s.pinned.length, s.folders.length, s.rest.map((r) => r.id)]).toEqual([0, 0, ["c"]]);
});

it("matchesQuery looks at title, path and host", () => {
    const idx = orgIndex(null);
    expect(matchesQuery(rows[0]!, idx, "login app")).toBe(true);
    expect(matchesQuery(rows[2]!, idx, "box")).toBe(true);
    expect(matchesQuery(rows[0]!, idx, "nope")).toBe(false);
});

it("helpers", () => {
    expect(displayText(null, "name", "k")).toBe("k");
    expect(parseLabels(" a, b ,a,, ")).toEqual(["a", "b"]);
    expect(newOrgId("tag", () => 0)).toMatch(/^tag-[a-z0-9]+000000$/);
});

it("railSessions keeps pinned sessions and otherwise only the running ones", () => {
    const row = (id: string, active: boolean) => ({ id, active, archivedAt: null }) as never;
    const rail = railSessions({ pinned: [row("p", false)], folders: [{ folder: { id: "f", name: "f" } as never, rows: [row("a", true), row("b", false)] }], rest: [row("c", false), row("d", true)] });
    expect(rail.map((r) => r.id)).toEqual(["p", "a", "d"]);
});

it("keeps older pins above running sessions, excludes archives and restores folder membership on unpin", () => {
    const list = [...rows, row("busy", 100, {}, { active: true }), row("gone", 200, {}, { archivedAt: 201 })];
    const pins = ["c", "gone", "b"].map((sessionId) => ({ sessionId, sortKey: null, pinnedAt: 1 }));
    const grouped = groupSessions(list, orgIndex({ ...snap, pins }));
    expect(railSessions(grouped).map((r) => r.id)).toEqual(["b", "c", "busy"]);
    const cleared = groupSessions(list, orgIndex({ ...snap, pins: [] }));
    expect(cleared.folders.flatMap((f) => f.rows.map((r) => r.id))).toEqual(["a", "b"]);
});
