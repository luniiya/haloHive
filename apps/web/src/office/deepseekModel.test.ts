import { getSprite } from "chibi-agents";
import { describe, expect, it } from "vitest";
import { deepseek } from "./deepseekModel";

const { idle: rows, tail_wag2: wagRows } = getSprite("deepseek").frames;

const detail = deepseek.detail!;

describe("DeepSeek-chan", () => {
    it("keeps the original eye highlights and blinks above the blanket", () => {
        const idle = detail("idle", 0);
        expect(idle).toEqual(rows);
        expect(detail("idle", 2)).toEqual(wagRows);
        expect(detail("idle", 7).slice(0, 22)).toEqual(detail("sleep", 0).slice(0, 22));
        expect(detail("sleep", 0)[17]!.slice(5, 10)).toBe("LDDDL");
    });

    it("alternates raised hands", () => {
        expect(detail("work", 1)[24]!.slice(5, 9)).toBe("KSSK");
        expect(detail("work", 0)[24]!.slice(17, 21)).toBe("KSSK");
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
