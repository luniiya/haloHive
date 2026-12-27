import { describe, expect, it } from "vitest";

import { publicHiveSessions, publicHiveUrl } from "./publicHiveModel";

describe("public Hive model", () => {
    it("builds a capability URL without duplicate slashes", () => {
        expect(publicHiveUrl("https://hive.example/", "a b")).toBe("https://hive.example/hive/a%20b");
    });

    it("maps public presence into active office agents", () => {
        expect(publicHiveSessions([{ id: "s1", harness: "claude", project: null, status: "working" }])).toEqual([
            { id: "s1", harness: "claude", project: null, busy: true, working: true, needsYou: false, title: "" },
        ]);
    });
});
