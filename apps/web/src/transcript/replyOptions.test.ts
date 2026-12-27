import { describe, expect, it } from "vitest";

import { splitReplyOptions } from "./replyOptions";

describe("splitReplyOptions", () => {
    it("splits a trailing options block", () => {
        expect(splitReplyOptions("Pick one.\n<options> <option>A</option>\n<option> B b </option></options>\n")).toEqual({
            text: "Pick one.",
            options: ["A", "B b"],
        });
    });

    it("leaves text alone when there is no block or it is not at the end", () => {
        expect(splitReplyOptions("plain")).toEqual({ text: "plain", options: [] });
        const mid = "use <options><option>x</option></options> like this";
        expect(splitReplyOptions(mid)).toEqual({ text: mid, options: [] });
    });

    it("drops an empty block", () => {
        expect(splitReplyOptions("Hi <options></options>")).toEqual({ text: "Hi", options: [] });
    });
});
