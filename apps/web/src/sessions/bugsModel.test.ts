import { describe, expect, it } from "vitest";

import { parseBugs, withDone } from "./bugsModel";

const item = (key: string, record: object) => ({ key, version: 0, value: Buffer.from(JSON.stringify(record)).toString("base64") });

describe("bugs", () => {
    it("reads newest first, skips junk and keeps non-ASCII text when marked done", () => {
        const bugs = parseBugs([item("bug/a", { title: "été", createdAt: 1 }), item("bug/b", { title: "new", createdAt: 2 }), { key: "bug/c", version: 0, value: "%%" }]);
        expect(bugs.map((b) => b.title)).toEqual(["new", "été"]);

        const done = withDone(bugs[1]!, true);
        expect(parseBugs([done])[0]).toMatchObject({ title: "été", done: true });
    });
});
