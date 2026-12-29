import { expect, it } from "vitest";
import { command, edit, hintLabels } from "./vimKeys";

it("parses only known commands", () => {
    for (const name of ["sessions", "chat", "new", "newchat", "settings", "hive", "stats", "q", "help"]) {
        expect(command(" :" + name + " ")).toBe(name);
    }
    for (const name of ["", "quit", "constructor", "new chat"]) expect(command(name)).toBeNull();
});

it.each([0, 1, 26, 27, 676, 677])("assigns unique fixed-width hints for %i targets", count => {
    const labels = hintLabels(count);
    expect(new Set(labels).size).toBe(count);
    expect(labels.every(label => label.length === labels[0]?.length)).toBe(true);
});

const text = "  one two\nx\nthree!";
it.each([
    ["h", 3, 2], ["l", 8, 8], ["l", 2, 3], ["h", 10, 10],
    ["0", 5, 0], ["^", 6, 2], ["$", 4, 8], ["gg", 13, 2], ["G", 4, 12],
    ["b", 6, 2], ["e", 2, 4], ["e", 4, 8], ["w", 4, 6], ["w", 12, 17],
    ["j", 8, 10], ["k", 10, 0], ["Escape", 9, 8], ["Escape", 10, 10],
] as const)("moves %s from %i to %i", (key, at, expected) => {
    expect(edit({ text, at }, key)).toMatchObject({ text, at: expected, insert: false });
});

it("retains the desired column across short lines", () => {
    const short = edit({ text, at: 4 }, "j");
    expect(edit(short, "j", short.column).at).toBe(16);
});

it.each([
    ["i", "abc", 1, true], ["a", "abc", 2, true], ["I", "abc", 0, true], ["A", "abc", 3, true],
    ["o", "abc\n", 4, true], ["O", "\nabc", 0, true], ["x", "ac", 1, false],
    ["dd", "", 0, false], ["dw", "a", 0, false], ["D", "a", 0, false], ["C", "a", 1, true],
] as const)("edits with %s", (key, result, at, insert) => {
    expect(edit({ text: "abc", at: 1 }, key)).toMatchObject({ text: result, at, insert });
});

it("deletes whole graphemes, trailing spaces and final lines", () => {
    expect(edit({ text: "a👩‍💻b", at: 1 }, "x").text).toBe("ab");
    expect(edit({ text, at: 2 }, "dw").text).toBe("  two\nx\nthree!");
    expect(edit({ text, at: 10 }, "dd").text).toBe("  one two\nthree!");
    expect(edit({ text, at: 13 }, "dd").text).toBe("  one two\nx");
    expect(edit({ text: "", at: 0 }, "dd")).toMatchObject({ text: "", at: 0 });
});
