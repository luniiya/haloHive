import { describe, expect, it } from "vitest";

import type { UsageDay, UsageModel } from "@/api/usage";
import {
    agentGroup, agentTotals, barAt, cacheHitRate, formatAxisDate, formatCount, formatHour, formatPercent, formatPointDate, formatTokens, formatUsd, formatUsdTick, HEAT_LEVELS, heatRows,
    labelIndexes, modelBars, niceTicks, parseRange, rangeDays, shares, stackSegments, timeline, tipLeft, TOKEN_KINDS, tokenKinds, weekdayName,
} from "./statsModel";

const NOW = Date.parse("2026-03-18T15:30:00Z");
const metrics = { apiEquivalentUsd: 0, cacheSavingsUsd: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estimated: false, unpricedTokens: 0, turns: 0 };
const day = (date: string, usd = 1, extra: Partial<UsageDay> = {}): UsageDay => ({ ...metrics, date, apiEquivalentUsd: usd, byAgent: { claude: usd }, turns: 1, ...extra });
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

describe("range", () => {
    it("reads known ranges and falls back to 30 days", () => {
        expect(parseRange("7d")).toBe("7d");
        expect(parseRange("all")).toBe("all");
        expect(parseRange("1y")).toBe("30d");
        expect(parseRange(null)).toBe("30d");
        expect([rangeDays("90d"), rangeDays("all")]).toEqual([90, null]);
    });
});

describe("series", () => {
    it("gives every agent a color group", () => {
        expect(["claude", "Codex", "agy", "antigravity", "gemini", "opencode:acp"].map(agentGroup)).toEqual(["claude", "codex", "gemini", "gemini", "gemini", "opencode"]);
        expect(["unknown", "mixed", "qwen", ""].map(agentGroup)).toEqual(["other", "other", "other", "other"]);
    });

    it("adds up agents that share a color", () => {
        expect(agentTotals([{ agent: "agy", apiEquivalentUsd: 2 }, { agent: "gemini", apiEquivalentUsd: 3 }, { agent: "kimi", apiEquivalentUsd: 1 }])).toEqual({ claude: 0, codex: 0, gemini: 5, opencode: 0, other: 1 });
    });

    it("keeps total-only tokens visible as other, never negative", () => {
        expect(tokenKinds({ ...metrics, totalTokens: 100 }).other).toBe(100);
        expect(tokenKinds({ ...metrics, totalTokens: 10, inputTokens: 20 })).toMatchObject({ input: 20, other: 0 });
    });

    it("shares add up to one and skip empty parts", () => {
        const parts = shares(TOKEN_KINDS, { output: 10, input: 0, cacheWrite: 30, cacheRead: 60, other: 0 });
        expect(parts.map((p) => [p.key, p.share])).toEqual([["output", 0.1], ["cacheWrite", 0.3], ["cacheRead", 0.6]]);
        expect(shares(TOKEN_KINDS, { output: 0, input: 0, cacheWrite: 0, cacheRead: 0, other: 0 })).toEqual([]);
    });

    it("counts cache hits against the whole prompt, not the output", () => {
        expect(cacheHitRate({ ...metrics, inputTokens: 10, cacheWriteTokens: 10, cacheReadTokens: 80, outputTokens: 500 })).toBe(0.8);
        expect(cacheHitRate({ ...metrics, outputTokens: 5 })).toBeNull();
    });
});

describe("formatting", () => {
    it("money", () => {
        expect(formatUsd(1234.5, "en")).toBe("$1,234.50");
        expect(formatUsd(0, "en")).toBe("$0.00");
        expect(formatUsd(-0, "en")).toBe("$0.00");
        expect(formatUsd(0.004, "en")).toBe("<$0.01");
        expect(formatUsd(0.005, "en")).toBe("$0.01");
        expect(formatUsd(-0.001, "en")).toBe("$0.00");
        expect(formatUsd(-3.1, "en")).toBe("-$3.10");
        expect(formatUsd(1234.5, "de")).toMatch(/^1\.234,50\s\$$/);
    });

    it("axis money", () => {
        expect([0, 50, 2500, 12_500].map((n) => formatUsdTick(n, "en"))).toEqual(["$0", "$50", "$2,500", "$12.5K"]);
        expect([0.5, 2.5, 0.002].map((n) => formatUsdTick(n, "en"))).toEqual(["$0.50", "$2.50", "$0.0020"]);
    });

    it("tokens and counts", () => {
        expect([0, 950, 12_340, 999_999, 142_800_000, 3_200_000_000].map((n) => formatTokens(n, "en"))).toEqual(["0", "950", "12.3K", "1M", "142.8M", "3.2B"]);
        expect(formatCount(6214, "en")).toBe("6,214");
    });

    it("percentages never round to a false 0 or 100", () => {
        expect([0, 0.00001, 0.875, 0.99999, 1].map((n) => formatPercent(n, "en"))).toEqual(["0%", "<0.1%", "87.5%", ">99.9%", "100%"]);
    });

    it("dates are UTC days", () => {
        const start = Date.parse("2026-03-18T00:00:00Z");
        expect(formatPointDate({ start, end: start }, "en")).toBe("Wed, Mar 18, 2026");
        expect(formatPointDate({ start, end: start + 6 * 86_400_000 }, "en")).toMatch(/^Mar 18\s–\s24, 2026$/);
        expect(formatAxisDate(start, "day", 7, "en")).toBe("18 Wed");
        expect(formatAxisDate(start, "week", 40, "en")).toBe("Mar 18");
        expect(formatAxisDate(start, "month", 30, "en")).toBe("Mar 26");
    });

    it("weekdays and hours", () => {
        expect([0, 1, 6].map((d) => weekdayName(d, "en", "short"))).toEqual(["Sun", "Mon", "Sat"]);
        expect([formatHour(0), formatHour(23)]).toEqual(["00", "23"]);
    });
});

describe("timeline", () => {
    it("fills quiet days up to today", () => {
        const { unit, points } = timeline([day("2026-03-14", 4), day("2026-03-17", 2)], "7d", NOW);
        expect(unit).toBe("day");
        expect(points.map((p) => iso(p.start))).toEqual(["2026-03-12", "2026-03-13", "2026-03-14", "2026-03-15", "2026-03-16", "2026-03-17", "2026-03-18"]);
        expect(points.map((p) => p.usd)).toEqual([0, 0, 4, 0, 0, 2, 0]);
    });

    it("handles no usage at all", () => {
        expect(timeline([], "all", NOW).points).toEqual([]);
        expect(timeline([], "30d", NOW).points).toHaveLength(30);
    });

    it("keeps the server's newest day when the local clock is behind", () => {
        expect(iso(timeline([day("2026-03-19")], "7d", NOW).points.at(-1)!.start)).toBe("2026-03-19");
    });

    it("carries agents, token types, savings and turns", () => {
        const d = day("2026-03-18", 5, { byAgent: { claude: 3, agy: 1, gemini: 0.5, kimi: 0.5 }, inputTokens: 10, outputTokens: 5, totalTokens: 20, cacheSavingsUsd: -1, turns: 7 });
        expect(timeline([d], "7d", NOW).points.at(-1)).toMatchObject({ usd: 5, tokens: 20, savings: -1, turns: 7, agents: { claude: 3, gemini: 1.5, other: 0.5 }, kinds: { input: 10, output: 5, other: 5 } });
    });

    it("groups long histories by week, then month, without losing usage", () => {
        const weekly = timeline([day("2025-09-03", 1), day("2025-09-07", 2), day("2025-09-08", 4)], "all", NOW);
        expect(weekly.unit).toBe("week");
        // weeks start on Monday; the first is cut to the first day with usage
        expect(weekly.points.slice(0, 2).map((p) => [iso(p.start), iso(p.end), p.usd])).toEqual([["2025-09-03", "2025-09-07", 3], ["2025-09-08", "2025-09-14", 4]]);
        expect(iso(weekly.points.at(-1)!.end)).toBe("2026-03-18");

        const monthly = timeline([day("2022-01-15", 1), day("2022-02-01", 2)], "all", NOW);
        expect(monthly.unit).toBe("month");
        expect(monthly.points.reduce((n, p) => n + p.usd, 0)).toBe(3);
        expect(monthly.points[1]).toMatchObject({ usd: 2 });
    });
});

describe("chart geometry", () => {
    it("picks round ticks that hold the maximum", () => {
        expect(niceTicks(87)).toEqual([0, 25, 50, 75, 100]);
        expect(niceTicks(100)).toEqual([0, 25, 50, 75, 100]);
        expect(niceTicks(0.35)).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
        for (const max of [0.0013, 1, 7.3, 999, 1001, 48_200_000]) {
            const ticks = niceTicks(max);
            expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
            expect(ticks.length).toBeLessThanOrEqual(5);
        }
    });

    it("has only a baseline without data", () => {
        expect([0, -1, NaN, Infinity].map((n) => niceTicks(n))).toEqual([[0], [0], [0], [0]]);
        expect(stackSegments([0, 0], 0, 100)).toEqual([]);
    });

    it("stacks from the baseline with gaps and skips zeros", () => {
        expect(stackSegments([50, 0, 25], 100, 200)).toEqual([{ index: 0, y: 100, height: 100 }, { index: 2, y: 50, height: 48 }]);
        const thin = stackSegments([50, 0.5], 100, 200)[1]!;
        expect(thin.height).toBeCloseTo(0.5);
    });

    it("spaces date labels back from the newest bar", () => {
        expect(labelIndexes(7, 10)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(labelIndexes(30, 5)).toEqual([5, 11, 17, 23, 29]);
        expect(labelIndexes(0, 5)).toEqual([]);
        expect(labelIndexes(3, 0)).toEqual([2]);
    });

    it("finds the bar under the pointer", () => {
        expect([0, 99, 100, 700].map((x) => barAt(x, 700, 7))).toEqual([0, 0, 1, 6]);
        expect([barAt(-1, 700, 7), barAt(701, 700, 7), barAt(5, 700, 0)]).toEqual([null, null, null]);
    });

    it("keeps the tooltip in the card", () => {
        expect(tipLeft(100, 200, 800)).toBe(114);
        expect(tipLeft(700, 200, 800)).toBe(486);
        // no room on either side: the edge away from the pointer
        expect([tipLeft(90, 200, 320), tipLeft(200, 200, 320), tipLeft(10, 400, 320)]).toEqual([104, 0, 0]);
        expect(tipLeft(110, 200, 320)).toBe(120);
    });
});

describe("heatmap", () => {
    const empty = () => Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ turns: 0, tokens: 0 })));

    it("puts Monday first and Sunday last", () => {
        const map = empty();
        map[0]![23] = { turns: 9, tokens: 90 };
        const rows = heatRows(map);
        expect(rows.map((r) => r.day)).toEqual([1, 2, 3, 4, 5, 6, 0]);
        expect(rows[6]!.cells[23]).toEqual({ turns: 9, tokens: 90, level: HEAT_LEVELS });
    });

    it("shades by turns, and any activity shows", () => {
        const map = empty();
        map[1] = map[1]!.map((_, h) => ({ turns: [100, 25, 1, 0][h] ?? 0, tokens: h < 4 ? 10 : 0 }));
        expect(heatRows(map)[0]!.cells.slice(0, 5).map((c) => c.level)).toEqual([5, 3, 1, 1, 0]);
    });

    it("stays 7 by 24 for empty or short data", () => {
        for (const map of [empty(), []]) {
            const rows = heatRows(map);
            expect(rows.map((r) => r.cells.length)).toEqual(Array(7).fill(24));
            expect(rows.every((r) => r.cells.every((c) => c.level === 0))).toBe(true);
        }
    });
});

describe("modelBars", () => {
    const model = (name: string, usd: number, tokens: number): UsageModel => ({ ...metrics, model: name, agent: "claude", pricedAs: name, apiEquivalentUsd: usd, totalTokens: tokens });

    it("measures against the dearest model", () => {
        expect(modelBars([model("a", 8, 1), model("b", 2, 9)]).map((m) => m.bar)).toEqual([1, 0.25]);
    });

    it("falls back to tokens when nothing is priced", () => {
        expect(modelBars([model("a", 0, 10), model("b", 0, 5)]).map((m) => m.bar)).toEqual([1, 0.5]);
        expect(modelBars([model("a", 0, 0)])[0]!.bar).toBe(0);
        expect(modelBars([])).toEqual([]);
    });
});
