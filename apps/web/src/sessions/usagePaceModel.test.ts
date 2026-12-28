import { describe, expect, it } from "vitest";
import { subscriptionTiles } from "./usageModel";
import { usageSignals } from "./usagePaceModel";

const now = 1_800_000_000_000;
const week = 604_800_000;
const meter = (usedPct: number, elapsed = 60, meterId = "seven_day") => ({
    meterId, usedPct, resetAtMs: now + week * (100 - elapsed) / 100,
});
const signals = (...groups: ReturnType<typeof meter>[][]) => usageSignals(subscriptionTiles(
    groups.map((meters, i) => ({ recordId: String(i), content: { v: { meters } } })), now,
), [], now);

describe("weekly room to spare", () => {
    it("requires both elapsed time and a substantial gap", () => {
        expect(signals([meter(0, 34)]).underused7d).toBe(false);
        expect(signals([meter(15, 35)]).underused7d).toBe(true);
        expect(signals([meter(16, 35)]).underused7d).toBe(false);
        expect(signals([meter(70, 99)]).underused7d).toBe(false);
    });

    it("keeps ties, early majorities and heavy usage quiet", () => {
        const low = [meter(10)];
        expect(signals(low, [meter(60)]).underused7d).toBe(false);
        expect(signals(low, [meter(0, 10)], [meter(0, 20)]).underused7d).toBe(false);
        expect(signals(low, [meter(60)], [meter(97)])).toMatchObject({ exhausted: false, underused7d: false });
        expect(signals(low, low, [meter(90)]).underused7d).toBe(true);
    });

    it("counts a subscription once and respects its overall pool", () => {
        const models = [meter(0, 60, "seven_day_opus"), meter(0, 60, "seven_day_sonnet")];
        expect(signals(models, [meter(80)]).underused7d).toBe(false);
        expect(signals([...models, meter(80)]).underused7d).toBe(false);
        expect(signals(models).underused7d).toBe(true);
    });

    it("excludes missing, invalid, expired and non-weekly data", () => {
        expect(signals().underused7d).toBe(false);
        expect(signals([meter(NaN), meter(0, NaN), meter(0, 100), meter(0, 90, "five_hour")]).underused7d).toBe(false);
        expect(signals([meter(10)], [meter(90, -1)], [meter(90, NaN)]).underused7d).toBe(true);
    });
});

describe("exhaustion", () => {
    it("checks all meters independently of weekly pace", () => {
        expect(signals([meter(98, 99, "five_hour"), meter(10)])).toMatchObject({ exhausted: true, underused7d: true });
        expect(signals([meter(100, NaN)]).exhausted).toBe(true);
        expect(signals([meter(98)]).exhausted).toBe(true);
        const tiles = subscriptionTiles([{ recordId: "a", content: { v: { meters: [meter(100)] } } }], now);
        expect(usageSignals(tiles, [], now + week).exhausted).toBe(false);
    });

    it("recognizes only current active usage blocks even without subscription data", () => {
        const issue = { scope: "primary_session", status: "failed", source: "usage_limit" };
        const row = { id: "s", active: true, archivedAt: null, latestTurnStatus: "failed", lastRuntimeIssue: issue };
        expect(usageSignals([], [row], now).exhausted).toBe(true);
        for (const patch of [
            { active: false }, { archivedAt: now }, { thinking: true }, { runtimeActivityState: "active" },
            { latestTurnStatus: "completed" }, { lastRuntimeIssue: { ...issue, source: "network" } },
            { lastRuntimeIssue: { ...issue, usageLimit: { resetAtMs: now } } },
        ]) expect(usageSignals([], [{ ...row, ...patch }], now).exhausted).toBe(false);
    });
});
