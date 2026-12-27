import { describe, expect, it } from "vitest";

import type { StoredMessage } from "@/api/sessions";
import { contextUsage, formatTokens, planMeters, meterPace, subscriptionTiles, tightestMeter, tileNames, tilePace, usageRefs, windowLabel } from "./usageModel";

const msg = (seq: number, usage?: Record<string, unknown>): StoredMessage => ({
    id: `m${seq}`,
    seq,
    localId: null,
    createdAt: seq,
    updatedAt: seq,
    content: { t: "plain", v: { role: "agent", content: { type: "output", data: usage ? { message: { usage } } : { type: "text" } } } },
});

describe("contextUsage", () => {
    it("reads the newest reported usage", () => {
        const u = contextUsage([
            msg(1, { input_tokens: 1, context_used_tokens: 10, context_window_tokens: 100 }),
            msg(2, { input_tokens: 4, context_used_tokens: 66_666, context_window_tokens: 1_000_000 }),
            msg(3),
        ]);
        expect(u).toMatchObject({ used: 66_666, window: 1_000_000 });
        expect(u?.pct).toBeCloseTo(6.67, 2);
    });

    it("derives used tokens and takes the window from an older message", () => {
        const u = contextUsage([msg(1, { input_tokens: 0, context_window_tokens: 200 }), msg(2, { input_tokens: 10, cache_read_input_tokens: 40 })]);
        expect(u).toMatchObject({ used: 50, window: 200, pct: 25 });
    });

    it("is null without a window, and capped at 100", () => {
        expect(contextUsage([msg(1, { input_tokens: 5 })])).toBeNull();
        expect(contextUsage([])).toBeNull();
        expect(contextUsage([msg(1, { context_used_tokens: 300, context_window_tokens: 200 })])?.pct).toBe(100);
    });
});

describe("plan meters", () => {
    const snapshot = {
        meters: [
            { meterId: "five_hour", label: "5-hour", remainingPct: 96, resetAtMs: 5 },
            { meterId: "seven_day", label: "Weekly", usedPct: 42, resetsAt: 9 },
            { meterId: "extra_usage", label: "Extra usage", remainingPct: null },
        ],
    };

    it("keeps meters with a known share and finds the tightest", () => {
        const meters = planMeters(snapshot);
        expect(meters).toEqual([
            { id: "five_hour", label: "5-hour", remainingPct: 96, resetAt: 5, windowMs: 5 * 3_600_000 },
            { id: "seven_day", label: "Weekly", remainingPct: 58, resetAt: 9, windowMs: 7 * 86_400_000 },
        ]);
        expect(tightestMeter(meters)?.id).toBe("seven_day");
        expect(tightestMeter([])).toBeNull();
        expect(planMeters(null)).toEqual([]);
    });
});

it("usageRefs and formatTokens", () => {
    expect(usageRefs({ providerAccountUsageRefsV1: { recordIds: ["a", 1], updatedAtMs: 7 } })).toEqual({ ids: ["a"], updatedAt: 7 });
    expect(usageRefs({})).toEqual({ ids: [], updatedAt: 0 });
    expect([formatTokens(950), formatTokens(66_666), formatTokens(1_000_000), formatTokens(1_250_000)]).toEqual(["950", "67k", "1M", "1.3M"]);
});

describe("meterPace", () => {
    const H = 3_600_000;
    const D = 24 * H;
    const week = (remainingPct: number, dayIndex: number, now = 0) =>
        meterPace({ id: "seven_day", label: "Weekly", remainingPct, windowMs: 7 * D, resetAt: now + 7 * D - dayIndex * D - H }, now);

    it("allows one more seventh of the week each day, the current day counting in full", () => {
        expect(week(100, 0).allowedPct).toBeCloseTo(100 / 7);
        expect(week(100, 2).allowedPct).toBeCloseTo(300 / 7);
        expect(week(100, 6).allowedPct).toBeCloseTo(100);
    });

    it("is over above the allowance, on track near it, under with two days or more unused", () => {
        expect(week(100 - 50, 2).pace).toBe("over");
        expect(week(100 - 40, 2).pace).toBe("on");
        expect(week(100 - 20, 2).pace).toBe("on");
        expect(week(100 - 14, 2).pace).toBe("under");
        expect(week(100, 0).pace).toBe("on");
    });

    it("gives a short window (5-hour) no pace, only a warning when nearly used up", () => {
        const fiveHour = (remainingPct: number) => meterPace({ id: "five_hour", label: "5-hour", remainingPct, windowMs: 5 * H, resetAt: 4.5 * H }, 0);
        expect(fiveHour(50)).toEqual({ pace: "on", allowedPct: null });
        expect(fiveHour(8)).toEqual({ pace: "over", allowedPct: null });
    });

    it("is over when nothing is left, and falls back to what is left without a window", () => {
        expect(week(0, 6).pace).toBe("over");
        expect(meterPace({ id: "x", label: "", remainingPct: 5, windowMs: null, resetAt: null }, 0)).toEqual({ pace: "over", allowedPct: null });
        expect(meterPace({ id: "x", label: "", remainingPct: 50, windowMs: null, resetAt: null }, 0).pace).toBe("on");
    });
});

describe("subscriptionTiles", () => {
    const rec = (recordId: string, v: unknown) => ({ recordId, content: { v } });
    it("makes one tile per subscription with limits, grouped by harness, shortest window ringed first", () => {
        const tiles = subscriptionTiles([
            rec("c2", { providerId: "codex", planLabel: "free", accountLabel: "me@x", meters: [{ meterId: "p", label: "Primary", remainingPct: 87, windowDurationMs: 30 * 86_400_000 }] }),
            rec("a2", { providerId: "claude", meters: [{ meterId: "seven_day", label: "Weekly", usedPct: 74 }, { meterId: "five_hour", label: "5-hour", usedPct: 86 }, { meterId: "x", label: "Extra usage" }] }),
            rec("a1", { providerId: "claude", planLabel: "max", meters: [{ meterId: "five_hour", label: "5-hour", usedPct: 6 }] }),
            rec("empty", { providerId: "claude", meters: [] }),
            rec("bad", null),
        ]);
        expect(tiles.map((x) => [x.id, x.agent, x.label, x.rings.map((m) => m.id)])).toEqual([
            ["a1", "claude", "max", ["five_hour"]],
            ["a2", "claude", "", ["five_hour", "seven_day"]],
            ["c2", "codex", "me@x", ["p"]],
        ]);
    });

    // The live case of 2026-12-06: two Pro subscriptions, one of them recorded twice from two config dirs.
    const HOUR = 3_600_000;
    const now = 1_796_580_500_000;
    const claude = (id: string, fetchedAtMs: number, weeklyUsed: number, weeklyReset: number, extra: Record<string, unknown> = {}) =>
        rec(id, {
            providerId: "claude",
            fetchedAtMs,
            ...extra,
            meters: [
                { meterId: "five_hour", label: "5-hour", usedPct: 4, resetAtMs: now + HOUR },
                { meterId: "seven_day", label: "Weekly", usedPct: weeklyUsed, resetAtMs: weeklyReset },
            ],
        });

    it("folds an older reading of the same account into the fresh one", () => {
        const tiles = subscriptionTiles(
            [
                claude("home-developer", now - 60_000, 40, now + 21 * HOUR),
                claude("home-main", now - 30_000, 33, now + 101 * HOUR),
                claude("laptop", now - 52 * HOUR, 13, now + 101 * HOUR),
            ],
            now,
        );
        expect(tiles.map((x) => x.id)).toEqual(["home-developer", "home-main"]);
    });

    it("keeps two accounts that happen to share a weekly reset, and differently named ones", () => {
        const reset = now + 50 * HOUR;
        // the older one has used more than the newer: a different account, not an earlier reading
        expect(subscriptionTiles([claude("a", now - 1000, 60, reset), claude("b", now, 20, reset)], now)).toHaveLength(2);
        expect(
            subscriptionTiles([claude("a", now - 1000, 10, reset, { accountLabel: "x@a" }), claude("b", now, 20, reset, { accountLabel: "y@b" })], now),
        ).toHaveLength(2);
    });

    it("shows a limit whose reset has passed as unused, and drops a record older than its longest limit", () => {
        const [tile] = subscriptionTiles([claude("a", now - 6 * HOUR, 40, now - HOUR), claude("old", now - 8 * 24 * HOUR, 50, now + HOUR)], now);
        expect(tile!.id).toBe("a");
        expect(tile!.meters.find((m) => m.id === "seven_day")).toMatchObject({ remainingPct: 100, resetAt: null });
    });
});

describe("windowLabel", () => {
    it("names the window in hours or days", () => {
        const m = { id: "x", label: "Primary", remainingPct: 1, resetAt: null };
        expect(windowLabel({ ...m, windowMs: 5 * 3_600_000 })).toBe("5h");
        expect(windowLabel({ ...m, windowMs: 7 * 86_400_000 })).toBe("7d");
        expect(windowLabel({ ...m, windowMs: null })).toBe("Primary");
    });
});

describe("tileNames", () => {
    it("uses the account name, or numbers an unnamed harness that repeats", () => {
        const tile = (id: string, agent: string, label = "") => ({ id, agent, label, meters: [], rings: [] });
        expect(tileNames([tile("a", "claude"), tile("b", "claude"), tile("c", "codex", "free"), tile("d", "agy")], (a) => a.toUpperCase())).toEqual({
            a: "CLAUDE 1",
            b: "CLAUDE 2",
            c: "CODEX · free",
            d: "AGY",
        });
    });
});

describe("tilePace", () => {
    const H = 3_600_000;
    const D = 24 * H;
    const meter = (id: string, remainingPct: number, windowMs: number, resetAt: number) => ({ id, label: id, remainingPct, windowMs, resetAt });
    it("follows the weekly limit, not the 5-hour one", () => {
        const tile = { id: "t", agent: "claude", label: "", meters: [], rings: [meter("five_hour", 5, 5 * H, H), meter("seven_day", 95, 7 * D, 6 * D)] };
        expect(tilePace(tile, 0)).toBe("on");
        expect(tilePace({ ...tile, rings: [meter("seven_day", 20, 7 * D, 6 * D)] }, 0)).toBe("over");
        expect(tilePace({ ...tile, rings: [meter("five_hour", 5, 5 * H, H)] }, 0)).toBeNull();
    });
});
