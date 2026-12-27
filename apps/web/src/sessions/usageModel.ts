/** Context-window and plan-limit usage shown as rings in the composer. */

import type { StoredMessage } from "@/api/sessions";

type Rec = Record<string, unknown>;
const isObject = (v: unknown): v is Rec => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type ContextUsage = { used: number; window: number; pct: number };

/** Token usage the agent attached to a message (Claude: `content.data.message.usage`). */
function messageUsage(m: StoredMessage): Rec | null {
    const v = isObject(m.content) && isObject(m.content.v) ? m.content.v : null;
    const content = v && isObject(v.content) ? v.content : null;
    const data = content && isObject(content.data) ? content.data : null;
    if (!data) return null;
    if (isObject(data.message) && isObject(data.message.usage)) return data.message.usage;
    return isObject(data.usage) ? data.usage : null;
}

/**
 * Context fill from the newest message that reports usage. Uses the reported used/window counts;
 * without a reported used count, input + cache tokens stand in. Null until a window is known.
 */
export function contextUsage(messages: readonly StoredMessage[]): ContextUsage | null {
    let used: number | null = null;
    let window: number | null = null;
    for (let i = messages.length - 1; i >= 0 && (used === null || window === null); i--) {
        const u = messageUsage(messages[i]!);
        if (!u) continue;
        if (used === null) {
            used =
                num(u.context_used_tokens) ??
                (num(u.input_tokens) ?? 0) + (num(u.cache_creation_input_tokens) ?? 0) + (num(u.cache_read_input_tokens) ?? 0);
        }
        window ??= num(u.context_window_tokens);
    }
    if (used === null || !window || window <= 0) return null;
    return { used, window, pct: Math.min(100, (used / window) * 100) };
}

export type PlanMeter = { id: string; label: string; remainingPct: number; resetAt: number | null; windowMs: number | null };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Window lengths of meters that do not report one (Claude). */
const KNOWN_WINDOWS: Record<string, number> = { five_hour: 5 * HOUR, seven_day: 7 * DAY, seven_day_opus: 7 * DAY, seven_day_sonnet: 7 * DAY };

/** Meters with a known remaining share, from a provider-account usage snapshot. */
export function planMeters(snapshot: unknown): PlanMeter[] {
    if (!isObject(snapshot) || !Array.isArray(snapshot.meters)) return [];
    const out: PlanMeter[] = [];
    for (const m of snapshot.meters) {
        if (!isObject(m)) continue;
        const remaining = num(m.remainingPct) ?? (num(m.usedPct) !== null ? 100 - num(m.usedPct)! : null);
        if (remaining === null) continue;
        out.push({
            id: typeof m.meterId === "string" ? m.meterId : String(out.length),
            label: typeof m.label === "string" ? m.label : "",
            remainingPct: Math.max(0, Math.min(100, remaining)),
            resetAt: num(m.resetAtMs) ?? num(m.resetsAt),
            windowMs: num(m.windowDurationMs) ?? (typeof m.meterId === "string" ? (KNOWN_WINDOWS[m.meterId] ?? null) : null),
        });
    }
    return out;
}

/** The tightest limit: the meter with the least left. */
export const tightestMeter = (meters: readonly PlanMeter[]): PlanMeter | null =>
    meters.reduce<PlanMeter | null>((low, m) => (!low || m.remainingPct < low.remainingPct ? m : low), null);

/** Usage record ids the session points at (`metadata.providerAccountUsageRefsV1`). */
export function usageRefs(meta: Rec): { ids: string[]; updatedAt: number } {
    const refs = isObject(meta.providerAccountUsageRefsV1) ? meta.providerAccountUsageRefsV1 : null;
    const ids = Array.isArray(refs?.recordIds) ? refs.recordIds.filter((x): x is string => typeof x === "string") : [];
    return { ids, updatedAt: num(refs?.updatedAtMs) ?? 0 };
}

export function formatTokens(n: number): string {
    if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${Math.round(n / 1000)}k`;
    return String(Math.round(n));
}

/**
 * How a limit is being spent compared with an even pace, the way tollgate budgets money: the window is cut
 * into days, each day adds its share to the allowance, and
 * unused slices carry over. Over the allowance so far means you run out before the reset at this rate;
 * two days or more unused means there is room to spare. Short windows (the 5-hour limit) get no pace,
 * only "over" when nearly used up.
 */
export type Pace = "over" | "on" | "under";

export function meterPace(meter: PlanMeter, now: number): { pace: Pace; allowedPct: number | null } {
    const used = 100 - meter.remainingPct;
    if (meter.remainingPct <= 0) return { pace: "over", allowedPct: null };
    const { windowMs, resetAt } = meter;
    // no window, or a short one (the 5-hour limit): no pace, only a warning when nearly used up
    if (!windowMs || !resetAt || windowMs < 2 * DAY) return { pace: meter.remainingPct <= 10 ? "over" : "on", allowedPct: null };
    const slice = DAY;
    const slices = Math.max(1, Math.round(windowMs / slice));
    const elapsed = Math.min(windowMs, Math.max(0, windowMs - (resetAt - now)));
    // the slice in progress counts in full, as tollgate's "day N allows N days"
    const current = Math.min(slices, Math.floor(elapsed / slice) + 1);
    const perSlice = 100 / slices;
    const allowedPct = current * perSlice;
    const pace: Pace = used > allowedPct ? "over" : used <= allowedPct - 2 * perSlice ? "under" : "on";
    return { pace, allowedPct };
}

/** One subscription in the sidebar: its harness, a name, and up to two limits drawn as rings (shortest window outside). */
export type SubscriptionTile = { id: string; agent: string; label: string; meters: PlanMeter[]; rings: PlanMeter[] };

type TileSource = { tile: SubscriptionTile; fetchedAt: number; raw: PlanMeter[] };

/**
 * Whether `older` is an earlier reading of the same subscription as `newer`. Older daemons keyed a
 * subscription on the machine's config dir, so one account used from two places left two records. A
 * long limit (the weekly one) resets at a time fixed per account, so the same reset to the millisecond
 * with no less used than before means the same account.
 */
function sameAccount(older: TileSource, newer: TileSource): boolean {
    if (older.tile.agent !== newer.tile.agent) return false;
    if (older.tile.label && newer.tile.label && older.tile.label !== newer.tile.label) return false;
    return older.raw.some((o) => {
        if (!o.resetAt || (o.windowMs ?? 0) < 2 * DAY) return false;
        const n = newer.raw.find((m) => m.id === o.id && m.resetAt === o.resetAt);
        return Boolean(n) && n!.remainingPct <= o.remainingPct;
    });
}

/**
 * Sidebar tiles from the account's usage records (`GET /v3/connect/provider-account-usage`): one per
 * subscription that reports at least one limit, grouped by harness in a stable order. A limit whose reset
 * has passed shows as unused; a record older than its longest limit says nothing about now and is left
 * out; a stale duplicate of the same account (see `sameAccount`) gives way to the fresher reading.
 */
export function subscriptionTiles(
    records: readonly { recordId: string; content?: { v?: unknown } | null }[],
    now: number = Date.now(),
): SubscriptionTile[] {
    const sources: TileSource[] = [];
    for (const r of records) {
        const snap = r.content?.v;
        const raw = planMeters(snap);
        if (!raw.length || !isObject(snap)) continue;
        const fetchedAt = num(snap.fetchedAtMs) ?? num(snap.observedAtMs) ?? now;
        const longest = Math.max(...raw.map((m) => m.windowMs ?? 0)) || 7 * DAY;
        if (now - fetchedAt > longest) continue;
        const meters = raw.map((m) => (m.resetAt !== null && m.resetAt <= now ? { ...m, remainingPct: 100, resetAt: null } : m));
        const agent = typeof snap.providerId === "string" ? snap.providerId : "";
        const name = [snap.accountLabel, snap.planLabel].find((x): x is string => typeof x === "string" && x.trim() !== "");
        const rings = [...meters].sort((a, b) => (a.windowMs ?? Infinity) - (b.windowMs ?? Infinity)).slice(0, 2);
        sources.push({ tile: { id: r.recordId, agent, label: name ?? "", meters, rings }, fetchedAt, raw });
    }
    const fresh = sources.filter((s) => !sources.some((o) => o !== s && o.fetchedAt > s.fetchedAt && sameAccount(s, o)));
    return fresh.map((s) => s.tile).sort((a, b) => a.agent.localeCompare(b.agent) || a.id.localeCompare(b.id));
}

/** A limit's window in a few letters ("5h", "7d"), or its label when the window is unknown. */
export function windowLabel(meter: PlanMeter): string {
    const ms = meter.windowMs;
    if (!ms) return meter.label;
    return ms < 2 * DAY ? `${Math.round(ms / HOUR)}h` : `${Math.round(ms / DAY)}d`;
}

/** What a tile is called: harness plus account/plan name, or a number when the same harness repeats unnamed. */
export function tileNames(tiles: readonly SubscriptionTile[], harnessName: (agent: string) => string): Record<string, string> {
    const count: Record<string, number> = {};
    for (const tile of tiles) count[tile.agent] = (count[tile.agent] ?? 0) + 1;
    const seen: Record<string, number> = {};
    const out: Record<string, string> = {};
    for (const tile of tiles) {
        const n = (seen[tile.agent] = (seen[tile.agent] ?? 0) + 1);
        const suffix = tile.label || ((count[tile.agent] ?? 0) > 1 ? String(n) : "");
        out[tile.id] = [harnessName(tile.agent), suffix].filter(Boolean).join(tile.label ? " · " : " ");
    }
    return out;
}

/** The pace the harness mark of a tile takes: that of its longest limit of two days or more (the weekly one), if any. */
export function tilePace(tile: SubscriptionTile, now: number): Pace | null {
    const long = tile.rings.filter((m) => (m.windowMs ?? 0) >= 2 * DAY).sort((a, b) => (b.windowMs ?? 0) - (a.windowMs ?? 0))[0];
    return long ? meterPace(long, now).pace : null;
}
