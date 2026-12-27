import { describe, expect, it } from "vitest";

import { changeRows, commitRequest, crumbs, fileView, formatBytes, joinPath, parentPath, parseDiff, sortEntries, type ScmSnapshot } from "./workspaceModel";
import { commitBody, logTailText, splitCommitDiff } from "./workspaceModel";

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

it("sortEntries puts folders first, natural order", () => {
    const out = sortEntries([
        { name: "b10.ts", type: "file" },
        { name: "src", type: "directory" },
        { name: "B2.ts", type: "file" },
        { name: "app", type: "directory" },
    ]);
    expect(out.map((e) => e.name)).toEqual(["app", "src", "B2.ts", "b10.ts"]);
});

describe("paths", () => {
    it("joins and finds parents inside the root only", () => {
        expect(joinPath("/a/b", "c")).toBe("/a/b/c");
        expect(joinPath("/", "c")).toBe("/c");
        expect(parentPath("/r/x/y", "/r")).toBe("/r/x");
        expect(parentPath("/r/x", "/r/")).toBe("/r");
        expect(parentPath("/r", "/r")).toBeNull();
        expect(parentPath("/other", "/r")).toBeNull();
    });
    it("builds crumbs below the root", () => {
        expect(crumbs("/r/x/y", "/r")).toEqual([
            { name: "x", path: "/r/x" },
            { name: "y", path: "/r/x/y" },
        ]);
        expect(crumbs("/r", "/r")).toEqual([]);
    });
});

describe("fileView", () => {
    it("decodes UTF-8 text", () => {
        expect(fileView("a.ts", b64("héllo\nworld"))).toEqual({ kind: "text", text: "héllo\nworld", lines: 2 });
    });
    it("treats NUL bytes and bad UTF-8 as binary", () => {
        expect(fileView("a.bin", btoa("ab\0cd"))).toEqual({ kind: "binary", bytes: 5 });
        expect(fileView("a.txt", btoa("\xff\xfe"))).toEqual({ kind: "binary", bytes: 2 });
    });
    it("shows images by extension", () => {
        expect(fileView("logo.PNG", "AAAA")).toEqual({ kind: "image", src: "data:image/png;base64,AAAA" });
    });
});

it("formatBytes", () => {
    expect(formatBytes(12)).toBe("12 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
});

it("parseDiff numbers lines and keeps headers as meta", () => {
    const rows = parseDiff("diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -3,2 +3,3 @@ fn\n keep\n-old\n+new\n+more\n\\ No newline at end of file\n");
    expect(rows.map((r) => r.kind)).toEqual(["meta", "meta", "meta", "hunk", "ctx", "del", "add", "add", "meta"]);
    expect(rows[4]).toMatchObject({ text: "keep", oldNo: 3, newNo: 3 });
    expect(rows[5]).toMatchObject({ text: "old", oldNo: 4, newNo: null });
    expect(rows[7]).toMatchObject({ text: "more", oldNo: null, newNo: 5 });
});

it("changeRows sums stats, conflicts first", () => {
    const stats = (a: number, r: number) => ({ includedAdded: a, includedRemoved: 0, pendingAdded: 0, pendingRemoved: r, isBinary: false });
    const snap: ScmSnapshot = {
        repo: { isRepo: true, rootPath: "/r" },
        branch: { head: "main", upstream: null, ahead: 0, behind: 0, detached: false },
        hasConflicts: true,
        entries: [
            { path: "z.ts", previousPath: null, kind: "modified", hasIncludedDelta: true, hasPendingDelta: false, stats: stats(2, 1) },
            { path: "a.ts", previousPath: null, kind: "conflicted", hasIncludedDelta: false, hasPendingDelta: true, stats: stats(0, 0) },
        ],
    };
    expect(changeRows(snap)).toEqual([
        { path: "a.ts", previousPath: null, kind: "conflicted", added: 0, removed: 0, binary: false, staged: false },
        { path: "z.ts", previousPath: null, kind: "modified", added: 2, removed: 1, binary: false, staged: true },
    ]);
});

it("commitRequest scopes to picked paths or everything", () => {
    expect(commitRequest("/r", " fix ", null)).toEqual({ cwd: "/r", message: "fix", scope: { kind: "all-pending" } });
    expect(commitRequest("/r", "x", ["a"])).toEqual({ cwd: "/r", message: "x", scope: { kind: "paths", include: ["a"] } });
});

it("logTailText drops the partial first line of a cut tail", () => {
    expect(logTailText("a\nb\n\n", false)).toBe("a\nb");
    expect(logTailText("rtial\nfull line\nlast", true)).toBe("full line\nlast");
    expect(logTailText("one", true)).toBe("one");
});

describe("splitCommitDiff", () => {
    const show = [
        "commit abc",
        "Author:     A <a@a>",
        "AuthorDate: Mon Dec 1 10:00:00 2026",
        "",
        "    Fix the thing",
        "",
        "    Longer body.",
        "",
        "diff --git a/src/one.ts b/src/one.ts",
        "index 1..2 100644",
        "--- a/src/one.ts",
        "+++ b/src/one.ts",
        "@@ -1,2 +1,2 @@",
        "-old",
        "+new",
        "+more",
        " same",
        "diff --git a/gone.txt b/gone.txt",
        "deleted file mode 100644",
        "--- a/gone.txt",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-bye",
        "diff --git a/old.md b/new.md",
        "similarity index 100%",
        "rename from old.md",
        "rename to new.md",
        "diff --git a/img.png b/img.png",
        "new file mode 100644",
        "Binary files /dev/null and b/img.png differ",
        "",
    ].join("\n");

    it("reads the message and one entry per file with kind and counts", () => {
        const { message, files } = splitCommitDiff(show);
        expect(message).toBe("Fix the thing\n\nLonger body.");
        expect(files.map((f) => [f.path, f.kind, f.added, f.removed, f.binary, f.previousPath])).toEqual([
            ["src/one.ts", "modified", 2, 1, false, null],
            ["gone.txt", "deleted", 0, 1, false, null],
            ["new.md", "renamed", 0, 0, false, "old.md"],
            ["img.png", "added", 0, 0, true, null],
        ]);
        expect(files[0]!.diff.startsWith("diff --git a/src/one.ts")).toBe(true);
        expect(files[0]!.diff).toContain("+more");
        expect(files[0]!.diff).not.toContain("gone.txt");
    });

    it("handles a commit without file changes", () => {
        expect(splitCommitDiff("commit abc\n\n    Empty\n")).toEqual({ message: "Empty", files: [] });
    });
});

describe("commitBody", () => {
    it("drops the subject and the trailers", () => {
        expect(commitBody("Subject\n\nWhy it changed.\n\nCo-Authored-By: X <x@y>\nSigned-off-by: Z <z@y>")).toBe("Why it changed.");
        expect(commitBody("Only a subject")).toBe("");
    });
});
