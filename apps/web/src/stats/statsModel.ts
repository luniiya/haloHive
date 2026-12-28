import type { HeatCell, StatsRange, UsageDay, UsageMetrics, UsageModel } from "@/api/usage";

export const STATS_RANGES: readonly StatsRange[] = ["7d", "30d", "90d", "all"];

export const parseRange = (value: string | null): StatsRange => STATS_RANGES.find((r) => r === value) ?? "30d";

/** Days in a range; null for all time. */
export const rangeDays = (range: StatsRange): number | null => (range === "all" ? null : parseInt(range, 10));

/* ---------- series ---------- */

/** Agents with their own color, in stacking order. The order and colors are checked for color blindness together. */
export const AGENT_GROUPS = ["claude", "codex", "gemini", "opencode", "other"] as const;
export type AgentGroup = (typeof AGENT_GROUPS)[number];

export function agentGroup(agent: string): AgentGroup {
    const id = agent.split(":")[0]!.trim().toLowerCase();
    if (id === "agy" || id === "antigravity") return "gemini";
    return AGENT_GROUPS.find((g) => g === id) ?? "other";
}

/** Token types, dearest per token first. `other` is usage reported only as a total. */
export const TOKEN_KINDS = ["output", "input", "cacheWrite", "cacheRead", "other"] as const;
export type TokenKind = (typeof TOKEN_KINDS)[number];

type Tokens = Pick<UsageMetrics, "totalTokens" | "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens">;

export function tokenKinds(m: Tokens): Record<TokenKind, number> {
    const known = m.outputTokens + m.inputTokens + m.cacheWriteTokens + m.cacheReadTokens;
    return { output: m.outputTokens, input: m.inputTokens, cacheWrite: m.cacheWriteTokens, cacheRead: m.cacheReadTokens, other: Math.max(0, m.totalTokens - known) };
}

export type Share<K> = { key: K; value: number; share: number };

/** Every non-zero part with its share of the whole, in the given order. */
export function shares<K extends string>(keys: readonly K[], values: Record<K, number>): Share<K>[] {
    const total = keys.reduce((n, k) => n + Math.max(0, values[k]), 0);
    return keys.filter((k) => values[k] > 0).map((key) => ({ key, value: values[key], share: values[key] / total }));
}

/** USD per agent color. */
export function agentTotals(byAgent: readonly { agent: string; apiEquivalentUsd: number }[]): Record<AgentGroup, number> {
    const out: Record<AgentGroup, number> = { claude: 0, codex: 0, gemini: 0, opencode: 0, other: 0 };
    for (const a of byAgent) out[agentGroup(a.agent)] += a.apiEquivalentUsd;
    return out;
}

/** Share of prompt tokens served from the cache; null without any prompt. */
export function cacheHitRate(m: Tokens): number | null {
    const prompt = m.inputTokens + m.cacheReadTokens + m.cacheWriteTokens;
    return prompt > 0 ? m.cacheReadTokens / prompt : null;
}

/* ---------- formatting ---------- */

const usdFormat = (locale: string, options: Intl.NumberFormatOptions = {}) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", ...options });

/** `$1,234.50`; amounts that would round to nothing read `<$0.01`. */
export function formatUsd(usd: number, locale: string): string {
    if (usd !== 0 && Math.abs(usd) < 0.005) return usd > 0 ? `<${usdFormat(locale).format(0.01)}` : usdFormat(locale).format(0);
    return usdFormat(locale).format(usd || 0);
}

/** Axis money: no cents on whole dollars, compact from 10,000. */
export function formatUsdTick(usd: number, locale: string): string {
    if (usd >= 10_000) return usdFormat(locale, { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(usd);
    const digits = Number.isInteger(usd) ? 0 : Math.max(2, Math.ceil(-Math.log10(usd)) + 1);
    return usdFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(usd);
}

/** `950`, `12.3K`, `142.8M`. */
export const formatTokens = (n: number, locale: string): string => new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const formatCount = (n: number, locale: string): string => new Intl.NumberFormat(locale).format(n);

/** One decimal, and never rounded to a false 0% or 100%. */
export function formatPercent(ratio: number, locale: string): string {
    const f = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    if (ratio > 0 && ratio < 0.001) return `<${f.format(0.001)}`;
    if (ratio < 1 && ratio >= 0.9995) return `>${f.format(0.999)}`;
    return f.format(ratio);
}

/* ---------- daily series ---------- */

const DAY = 86_400_000;
const utcDay = (ms: number) => Math.floor(ms / DAY) * DAY;
const dayMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

export type BucketUnit = "day" | "week" | "month";
/** One bar: the UTC days `start` to `end`, both included. */
export type Point = { start: number; end: number; usd: number; tokens: number; savings: number; turns: number; agents: Record<AgentGroup, number>; kinds: Record<TokenKind, number> };

/** More days than this no longer read as separate bars. */
const MAX_BARS = 120;

function bucketStart(day: number, unit: BucketUnit): number {
    const d = new Date(day);
    if (unit === "week") return day - ((d.getUTCDay() + 6) % 7) * DAY;
    if (unit === "month") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    return day;
}

/** The API lists active days only. This fills the quiet ones with zeros, and groups long histories by week or month. */
export function timeline(series: readonly UsageDay[], range: StatsRange, now: number): { unit: BucketUnit; points: Point[] } {
    const days = rangeDays(range);
    if (!series.length && days === null) return { unit: "day", points: [] };
    const known = series.map((d) => dayMs(d.date));
    // a clock behind the server's must not hide its newest day
    const last = Math.max(utcDay(now), ...known);
    const first = days === null ? Math.min(...known) : Math.min(last - (days - 1) * DAY, ...known);
    const count = (last - first) / DAY + 1;
    const unit: BucketUnit = count <= MAX_BARS ? "day" : count <= MAX_BARS * 7 ? "week" : "month";
    const byDay = new Map(series.map((d, i) => [known[i]!, d]));
    const points: Point[] = [];
    let current: number | null = null;
    for (let day = first; day <= last; day += DAY) {
        const start = bucketStart(day, unit);
        if (start !== current) {
            current = start;
            points.push({ start: day, end: day, usd: 0, tokens: 0, savings: 0, turns: 0, agents: agentTotals([]), kinds: { output: 0, input: 0, cacheWrite: 0, cacheRead: 0, other: 0 } });
        }
        const point = points[points.length - 1]!;
        point.end = day;
        const d = byDay.get(day);
        if (!d) continue;
        point.usd += d.apiEquivalentUsd;
        point.tokens += d.totalTokens;
        point.savings += d.cacheSavingsUsd;
        point.turns += d.turns;
        for (const [agent, usd] of Object.entries(d.byAgent)) point.agents[agentGroup(agent)] += usd;
        const kinds = tokenKinds(d);
        for (const k of TOKEN_KINDS) point.kinds[k] += kinds[k];
    }
    return { unit, points };
}

/** Tooltip date: the day, or the days a week or month bar covers. */
export function formatPointDate(p: Pick<Point, "start" | "end">, locale: string): string {
    if (p.start === p.end) return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(p.start);
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).formatRange(p.start, p.end);
}

export function formatAxisDate(start: number, unit: BucketUnit, bars: number, locale: string): string {
    const options: Intl.DateTimeFormatOptions = unit === "month" ? { month: "short", year: "2-digit" } : bars <= 7 ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short" };
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(start);
}

/* ---------- chart geometry ---------- */

/** Round axis values from 0 up to the first one that holds `max`. */
export function niceTicks(max: number, steps = 4): number[] {
    if (!(max > 0) || !Number.isFinite(max)) return [0];
    const raw = max / steps;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw * (1 - 1e-9))! * power;
    const count = Math.ceil(max / step - 1e-9);
    // toPrecision drops float noise such as 0.30000000000000004
    return Array.from({ length: count + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

export type Segment = { index: number; y: number; height: number };

/** Stacks values up from the baseline (`y` counts down from the top), with a gap between neighbours. */
export function stackSegments(values: readonly number[], max: number, height: number, gap = 2): Segment[] {
    if (!(max > 0)) return [];
    const out: Segment[] = [];
    let base = height;
    values.forEach((value, index) => {
        if (!(value > 0)) return;
        const full = (value / max) * height;
        // the gap comes out of the segment above it, but never swallows a thin one
        const cut = out.length ? Math.min(gap, full / 2) : 0;
        out.push({ index, y: base - full, height: full - cut });
        base -= full;
    });
    return out;
}

/** Which bars get a date: evenly spaced, always counting back from the newest. */
export function labelIndexes(count: number, slots: number): number[] {
    if (count <= 0) return [];
    const step = Math.ceil(count / Math.max(1, slots));
    const out: number[] = [];
    for (let i = count - 1; i >= 0; i -= step) out.unshift(i);
    return out;
}

/** Bar under a pointer at `x`; null outside the plot. */
export function barAt(x: number, width: number, count: number): number | null {
    if (count <= 0 || !(width > 0) || x < 0 || x > width) return null;
    return Math.min(count - 1, Math.floor((x / width) * count));
}

/** Left edge of a tooltip beside `x`: right of it, else left of it. A narrow card has no room beside it, so there the tooltip takes the far edge. */
export function tipLeft(x: number, tip: number, width: number, gap = 14): number {
    if (x + gap + tip <= width) return x + gap;
    if (x - gap - tip >= 0) return x - gap - tip;
    return x < width / 2 ? Math.max(0, width - tip) : 0;
}

/* ---------- heatmap ---------- */

export const HEAT_LEVELS = 5;
export type HeatSlot = HeatCell & { level: number };
/** `day` is the UTC weekday, Sunday 0. */
export type HeatRow = { day: number; cells: HeatSlot[] };

/** Monday-first rows with a shade per hour. The root keeps one very busy hour from flattening the rest. */
export function heatRows(heatmap: readonly (readonly HeatCell[])[]): HeatRow[] {
    const max = heatmap.reduce((m, row) => row.reduce((n, c) => Math.max(n, c.turns), m), 0);
    const level = (c: HeatCell) => {
        if (c.turns > 0) return Math.ceil(Math.sqrt(c.turns / max) * HEAT_LEVELS);
        // a turn that ran past the hour: tokens, but no turn of its own
        return c.tokens > 0 ? 1 : 0;
    };
    return [1, 2, 3, 4, 5, 6, 0].map((day) => ({
        day,
        cells: Array.from({ length: 24 }, (_, hour) => {
            const c = heatmap[day]?.[hour] ?? { turns: 0, tokens: 0 };
            return { turns: c.turns, tokens: c.tokens, level: level(c) };
        }),
    }));
}

// 2023-01-01 was a Sunday
export const weekdayName = (day: number, locale: string, style: "short" | "long"): string =>
    new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" }).format(Date.UTC(2023, 0, 1 + day));

export const formatHour = (hour: number): string => String(hour).padStart(2, "0");

/* ---------- rankings ---------- */

/** Models with their bar length against the longest one; by tokens when nothing has a price. */
export function modelBars(models: readonly UsageModel[]): (UsageModel & { bar: number })[] {
    const priced = models.some((m) => m.apiEquivalentUsd > 0);
    const value = (m: UsageModel) => (priced ? m.apiEquivalentUsd : m.totalTokens);
    const max = Math.max(0, ...models.map(value));
    return models.map((m) => ({ ...m, bar: max > 0 ? Math.max(0, value(m)) / max : 0 }));
}
