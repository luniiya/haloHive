import { expect, it } from "vitest";

import type { SessionRow } from "@/api/sessions";
import { appendPage, archiveView, initialArchive, removeArchived } from "./archivedListModel";

const day = (date: number) => new Date(2026, 5, date).getTime();
const now = day(12); // Friday
const row = (id: string, at = now): SessionRow => ({
    id, updatedAt: now, meaningfulActivityAt: at, archivedAt: now, active: false, activeAt: 0,
    createdAt: 0, seq: 0, metadataVersion: 0, agentState: null, agentStateVersion: 0,
    metadata: JSON.stringify({ name: "Résumé", host: "Studio", path: "/project/web", flavor: "codex:default" }),
});
const page = (...sessions: SessionRow[]) => ({ sessions, hasNext: true, nextCursor: "a" });
const first = appendPage(initialArchive, page(row("one"), row("two")));

it("preserves order and ignores duplicate and restored rows across page boundaries", () => {
    const next = appendPage(removeArchived(first, "one"), {
        ...page(row("two"), row("one"), row("three"), row("three")), nextCursor: "b",
    });
    expect(next.rows.map((r) => r.id)).toEqual(["two", "three"]);
    expect(next.cursor).toBe("b");
    expect(first.rows).toHaveLength(2);
});

it("stops on missing, exhausted or cycling cursors", () => {
    expect(appendPage(first, { ...page(), nextCursor: null }).cursor).toBeNull();
    expect(appendPage(first, { ...page(), hasNext: false, nextCursor: "b" }).cursor).toBeNull();
    const second = appendPage(first, { ...page(), nextCursor: "b" });
    expect(appendPage(second, page()).cursor).toBeNull();
});

it("groups activity at local midnight and Monday boundaries even when archived together", () => {
    const state = appendPage(initialArchive, page(row("a"), row("b", day(11)), row("c", day(8)), row("d", day(8) - 1)));
    const { groups } = archiveView(state, now, "", "", false);
    expect(Object.values(groups).map((group) => group.map((r) => r.id))).toEqual([["a"], ["b"], ["c"], ["d"]]);
});

it("keeps Sunday under Yesterday on Monday", () => {
    const state = appendPage(initialArchive, page(row("a", day(7)), row("b", day(6))));
    expect(archiveView(state, day(8), "", "", false).groups.archiveYesterday).toHaveLength(1);
});

it("combines multi-word accent-insensitive search with the agent filter", () => {
    expect(archiveView(first, now, "studio WEB resume one", "codex", false).count).toBe(1);
    expect(archiveView(first, now, "resume", "gemini", false).count).toBe(0);
    expect(archiveView(first, now, "codex", "", false).agents).toEqual(["codex"]);
});

it("falls back to the ID and update time for incomplete rows", () => {
    const state = appendPage(initialArchive, page({ ...row("abcdefghij"), metadata: "{", meaningfulActivityAt: undefined }));
    expect(state.rows[0]).toMatchObject({ title: "abcdefgh", at: now, subtitle: "" });
});

it("only reports empty results or completion once pagination finishes", () => {
    const end = appendPage(first, { ...page(), hasNext: false });
    expect(archiveView(initialArchive, now, "", "", true).status).toBe("loading");
    expect(archiveView(first, now, "missing", "", false).status).toBe("more");
    expect(archiveView(end, now, "missing", "", false).status).toBe("noMatches");
    expect(archiveView(end, now, "", "", false).status).toBe("end");
    expect(archiveView({ ...end, rows: [] }, now, "", "", false).status).toBe("empty");
});
