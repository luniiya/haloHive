import { expect, it } from "vitest";
import { splitCommitDiff, parseDiff } from "./workspaceModel";

it("decodes Git octal UTF-8, escaped quotes and tabs even for binary paths", () => {
    const { files } = splitCommitDiff(String.raw`diff --git "a/\303\251.png" "b/\303\251.png"
Binary files differ
diff --git a/old b/new
rename from "old\tfile"
rename to "new\"file"`);
    expect(files[0]).toMatchObject({ path: "é.png", binary: true });
    expect(files[1]).toMatchObject({ previousPath: "old\tfile", path: 'new"file', kind: "renamed" });
});

it("counts header-like content across hunks and keeps no-newline markers out of counts", () => {
    const { files } = splitCommitDiff("diff --git a/a b/a\n@@ -3 +3 @@\n--- first\n+++ second\n@@ -8 +8,2 @@\n same\n+more\n\\ No newline at end of file");
    expect(files[0]).toMatchObject({ path: "a", added: 2, removed: 1 });
    expect(
        parseDiff(files[0]!.diff)
            .filter((r) => r.kind === "add")
            .map((r) => r.newNo),
    ).toEqual([3, 9]);
});

it("handles spaces, CRLF, and /dev/null without mode metadata", () => {
    const { files } = splitCommitDiff("diff --git a/a b/a b/a b/a\r\n--- /dev/null\r\n+++ b/a b/a\t\r\ndiff --git a/b b/b\r\n--- a/b\r\n+++ /dev/null");
    expect(files.map((f) => [f.kind, f.path])).toEqual([
        ["added", "a b/a"],
        ["deleted", "b"],
    ]);
});
