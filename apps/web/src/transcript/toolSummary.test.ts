import { describe, expect, it } from "vitest";

import { turnPatches, formatToolInput, toolSummary, visibleToolInput } from "./toolSummary";

describe("toolSummary", () => {
    it("picks the most telling field", () => {
        expect(toolSummary({ command: "npm test\nmore", description: "run" })).toBe("npm test");
        expect(toolSummary({ file_path: "/home/u/p/a.ts" }, "/home/u")).toBe("~/p/a.ts");
        expect(toolSummary({ pattern: "foo", path: "." })).toBe("foo");
        expect(toolSummary({ other: 1 })).toBe("");
        expect(toolSummary(null)).toBe("");
    });

    it("caps long lines", () => {
        expect(toolSummary({ command: "x".repeat(300) })).toHaveLength(160);
    });

    it("formats input", () => {
        expect(formatToolInput("raw")).toBe("raw");
        expect(formatToolInput({ a: 1 })).toBe('{\n  "a": 1\n}');
    });
});

describe("visibleToolInput", () => {
    it("drops underscore keys", () => {
        expect(visibleToolInput({ a: 1, _halohive: { v: 2 } })).toEqual({ a: 1 });
        expect(visibleToolInput("s")).toBe("s");
    });
});

it("renders complete turn diffs and preserves the raw fallback for mixed files", () => {
    const file = { file_path: "file.ts", unified_diff: "@@ -1 +1 @@\n-old\n+new" };
    expect(turnPatches({ files: [file] })).toEqual([{ path: "file.ts", text: file.unified_diff }]);
    expect(turnPatches({ files: [file, { oldText: "old" }] })).toBeNull();
    expect(turnPatches({ files: [{ ...file, unified_diff: "truncated" }] })).toBeNull();
});
