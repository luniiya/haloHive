import { describe, expect, it } from "vitest";

import { chibiFor, type Pose } from "./chibis";

describe("chibis", () => {
    it("draws every harness frame as a clean rectangle with only palette colors", () => {
        for (const h of ["claude", "codex", "agy", "grok", "copilot", "qwen", "someone-new"]) {
            const c = chibiFor(h);
            const width = c.frame("idle", 0)[0]!.length;
            for (const pose of ["idle", "work", "sleep", "walk"] as Pose[])
                for (let step = 0; step < 8; step++) {
                    const map = c.frame(pose, step);
                    for (const row of map) {
                        expect(row.length, `${h} ${pose} ${step}`).toBe(width);
                        for (const ch of row) if (ch !== ".") expect(c.palette[ch], `${h} '${ch}'`).toBeDefined();
                    }
                }
        }
    });
});
