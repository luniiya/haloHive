import { describe, expect, it } from "vitest";

import { applyCommand, matchCommands, slashCommands, slashQuery } from "./slashModel";

describe("slashCommands", () => {
    it("merges details, names and defaults without duplicates", () => {
        const list = slashCommands({
            slashCommandDetails: [{ command: "review", description: "Review a PR" }, { command: "/clear" }],
            slashCommands: ["review", "init", "bad name", 3],
        });
        expect(list).toEqual([
            { command: "review", description: "Review a PR" },
            { command: "clear", description: "Clear the conversation" },
            { command: "init" },
            { command: "compact", description: "Compact the conversation history" },
        ]);
    });

    it("falls back to the defaults", () => {
        expect(slashCommands({}).map((c) => c.command)).toEqual(["compact", "clear"]);
    });
});

describe("slashQuery", () => {
    it("reads the first word while the caret is in it", () => {
        expect(slashQuery("/", 1)).toBe("");
        expect(slashQuery("/Com", 4)).toBe("com");
        expect(slashQuery("/com more", 4)).toBe("com");
    });

    it("is null outside a leading command", () => {
        expect(slashQuery("hi /com", 7)).toBeNull();
        expect(slashQuery("/compact ", 9)).toBeNull();
        expect(slashQuery("/compact", 3)).toBeNull();
        expect(slashQuery("/a", 0)).toBeNull();
    });
});

describe("matchCommands", () => {
    const all = [{ command: "review" }, { command: "compact" }, { command: "clear" }, { command: "pr-comments" }];

    it("puts prefix matches first, sorted, then substring matches", () => {
        expect(matchCommands(all, "c").map((c) => c.command)).toEqual(["clear", "compact", "pr-comments"]);
        expect(matchCommands(all, "").map((c) => c.command)).toEqual(["clear", "compact", "pr-comments", "review"]);
    });

    it("hides the list once the only match is typed in full", () => {
        expect(matchCommands(all, "review")).toEqual([]);
    });
});

describe("applyCommand", () => {
    it("replaces the typed word and keeps the rest", () => {
        expect(applyCommand("/co", 3, "compact")).toEqual({ text: "/compact ", caret: 9 });
        expect(applyCommand("/re  the diff", 3, "review")).toEqual({ text: "/review the diff", caret: 8 });
    });
});
