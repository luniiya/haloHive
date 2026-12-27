import { describe, expect, it } from "vitest";

import { imageToken, insertToken, nextPasteNumber, pastedImageName, pastedTextName, removeToken, shouldCollapse, textToken } from "./pasteModel";

describe("tokens", () => {
    it("names images and counts extra lines of pasted text", () => {
        expect(imageToken(1)).toBe("[Image #1]");
        expect(textToken(2, "a\nb\nc")).toBe("[Pasted text #2 +2 lines]");
        expect(textToken(3, "x".repeat(900))).toBe("[Pasted text #3]");
    });

    it("collapses only long text", () => {
        expect(shouldCollapse("one\ntwo")).toBe(false);
        expect(shouldCollapse(Array(9).fill("l").join("\n"))).toBe(true);
        expect(shouldCollapse("x".repeat(801))).toBe(true);
    });
});

describe("pastedImageName", () => {
    it("numbers the file and keeps its extension", () => {
        expect(pastedImageName("image.png", "image/png", 3)).toBe("image-3.png");
        expect(pastedImageName("blob", "image/jpeg", 1)).toBe("image-1.jpg");
        expect(pastedImageName("", "", 2)).toBe("image-2.png");
    });
});

describe("insertToken", () => {
    it("pads with spaces only where it would touch a word", () => {
        expect(insertToken("see this", 8, 8, "[Image #1]")).toEqual({ text: "see this [Image #1]", caret: 19 });
        expect(insertToken("ab", 1, 1, "[Image #1]")).toEqual({ text: "a [Image #1] b", caret: 13 });
        expect(insertToken("", 0, 0, "[Image #1]")).toEqual({ text: "[Image #1]", caret: 10 });
    });

    it("replaces the selection", () => {
        expect(insertToken("keep DROP end", 5, 9, "[Image #2]").text).toBe("keep [Image #2] end");
    });
});

describe("removeToken", () => {
    it("removes the marker and one neighbouring space", () => {
        expect(removeToken("a [Image #1] b", "[Image #1]")).toBe("a b");
        expect(removeToken("look [Image #1]", "[Image #1]")).toBe("look");
        expect(removeToken("nothing", "[Image #1]")).toBe("nothing");
    });
});

describe("nextPasteNumber", () => {
    it("goes past every marker in the text and every attached file's marker", () => {
        expect(nextPasteNumber("")).toBe(1);
        expect(nextPasteNumber("[Image #1] and [Pasted text #4 +2 lines]")).toBe(5);
        expect(nextPasteNumber("[Image #1]", [undefined, "[Pasted text #7 +3 lines]"])).toBe(8);
    });
});

describe("pastedTextName", () => {
    it("numbers the text file like its marker", () => {
        expect(pastedTextName(3)).toBe("pasted-text-3.txt");
    });
});
