import { describe, expect, it } from "vitest";
import { deepseek } from "./deepseekModel";
import { parts } from "./deepseekParts.json";

const detail = deepseek.detail!;

describe("DeepSeek-chan", () => {
    it("keeps the original eye highlights and blinks above the blanket", () => {
        const idle = detail("idle", 0);
        expect(idle).toHaveLength(32);
        expect(idle[15]!.slice(9, 13)).toBe("KEGE");
        expect(idle[15]!.slice(19, 23)).toBe("EGEK");
        expect(detail("idle", 7).slice(0, 22)).toEqual(detail("sleep", 0).slice(0, 22));
        expect(detail("sleep", 0)[16]!.slice(9, 13)).toBe("KSSK");
        expect(detail("idle", 2).slice(25)).not.toEqual(idle.slice(25));
    });

    it("sits and alternates raised hands in front of the hair", () => {
        const work = detail("work", 1);
        expect(work[29]!.slice(10, 22)).toBe(parts.legsSit.rows[0]);
        expect(work[18]!.slice(4, 8)).toBe("KSSK");
        expect(detail("work", 0)[18]!.slice(24, 28)).toBe("KSSK");
        expect(work[18]!.slice(14, 18)).toBe("KMMK");
    });

    it("mirrors the entire walk including the tail and hides the face going away", () => {
        for (let step = 0; step < 4; step++) {
            const right = detail("walk", step, "right");
            expect(detail("walk", step, "left")).toEqual(right.map((row) => [...row].reverse().join("")));
            expect(detail("walk", step, "up").join("")).not.toMatch(/[GMP]/);
            expect(right.every((row) => row.length === 32)).toBe(true);
        }
    });
});
