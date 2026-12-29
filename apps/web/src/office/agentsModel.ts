// Each harness keeps its peak concurrent workers until their individual idle deadlines.

import { isMythicWaifu } from "./waifuModel";
import type { Seat } from "./officeModel";

/** A session as the office sees it. `busy` = it requests a desk, subject to the online grace period; `working` = typing away right now;
 *  `pinned` = it gets the VIP desks first. */
export type OfficeSession = { id: string; harness: string; project: string | null; busy: boolean; working: boolean; needsYou: boolean; title: string; pinned?: boolean;
    /** The mascot of its model, when that is not the harness's own (`resolveChibiFlavor`). */
    look?: string;
    /** When something last happened in it, if known: it falls asleep a while after (sleepModel). */
    quietSince?: number;
    createdAt?: number;
    chat?: boolean };

export type Agent = {
    isMythicWaifu?: boolean;
    id: string;
    harness: string;
    /** Whose mascot it wears if not its harness's: that of the model its session runs. Kept while resting. */
    look?: string;
    /** The session it works on right now; null = resting. */
    sessionId: string | null;
    /** The session it worked on last (kept while resting, so the same agent comes back for it). */
    lastSessionId: string | null;
    /** Desk while working, sofa spot while resting; null = no free seat (stands in the area). */
    seatId: string | null;
    /** Updated while working, then fixed at task end for the entire rest. */
    lastWorkedAt: number;
};

export const DESK_GRACE_MS = 5 * 60 * 1000;
export const IDLE_LEAVE_MS = 24 * 60 * 60 * 1000;

/** Only online sessions between turns have a timed desk release. */
export function deskReleaseAt(session: OfficeSession): number {
    return session.busy && !session.working && !session.needsYou && session.quietSince !== undefined
        ? session.quietSince + DESK_GRACE_MS : Infinity;
}

export const departureAt = (agent: Agent) => agent.sessionId ? Infinity : agent.lastWorkedAt + IDLE_LEAVE_MS;

/** The mascot id an agent (or whoever works on a session) is drawn as. */
export const lookOf = (a: Pick<Agent, "harness" | "look">): string => a.look ?? a.harness;

const byRecent = (a: Agent, b: Agent) => b.lastWorkedAt - a.lastWorkedAt || a.id.localeCompare(b.id);

function newId(harness: string, taken: ReadonlySet<string>): string {
    for (let i = 1; ; i++) if (!taken.has(`${harness}-${i}`)) return `${harness}-${i}`;
}

/** Stable pseudo-random score (FNV-1a): the same key always gives the same number, so the office stays pure. */
function score(key: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
    return h >>> 0;
}

/** A random-looking but stable pick among free seats: each key ranks the seats its own way. */
function pickFree(pool: readonly Seat[], taken: ReadonlySet<string>, key: string): string | null {
    let best: Seat | null = null;
    for (const s of pool) if (!taken.has(s.id) && (!best || score(`${key}:${s.id}`) < score(`${key}:${best.id}`))) best = s;
    return best?.id ?? null;
}

/** Desks a session may use: its project's desks, else the open (unassigned) desks. */
function deskPool(seats: readonly Seat[], project: string | null): Seat[] {
    const desks = seats.filter((s) => s.kind === "desk");
    const own = desks.filter((s) => project && s.project === project);
    return own.length ? own : desks.filter((s) => s.project === null);
}

/** VIP desks a pinned session may claim, even when its project has desks of its own: any but another project's. */
const vipPool = (seats: readonly Seat[], project: string | null): Seat[] => seats.filter((s) => s.kind === "desk" && s.vip && (s.project === null || s.project === project));

/** Sweep backwards. Each new high records the latest instant that many workers
 * were needed. Count ends before starts at a tie for closed intervals. */
function peakSlots(sessions: readonly OfficeSession[], now: number) {
    type Slot = { session: OfficeSession; end: number };
    const events: { time: number; delta: number; session: OfficeSession }[] = [];
    for (const session of sessions) {
        if (session.chat) continue;
        const end = session.busy ? now : session.quietSince;
        if (end === undefined || end <= now - IDLE_LEAVE_MS) continue;
        const time = Math.min(now, end);
        events.push({ time, delta: 1, session });
        events.push({ time: Math.min(session.createdAt ?? time, time), delta: -1, session });
    }
    events.sort((a, b) => b.time - a.time || b.delta - a.delta ||
        Number(b.session.busy) - Number(a.session.busy) || a.session.id.localeCompare(b.session.id));
    const peaks = new Map<string, Slot[]>();
    const counts = new Map<string, number>();
    for (const { time, delta, session } of events) {
        const { harness } = session;
        const count = (counts.get(harness) ?? 0) + delta;
        counts.set(harness, count);
        const slots = peaks.get(harness) ?? [];
        if (count > slots.length) {
            slots.push({ session, end: time });
            peaks.set(harness, slots);
        }
    }
    return peaks;
}

/**
 * Next office state from the previous agents and the live sessions. Pure: same input, same output.
 * A new task goes to the agent that last worked on that session, else the most recently busy rester of the
 * same harness, else a newcomer. Everyone at work looks like the model their session runs now.
 */
export function assignAgents(prev: readonly Agent[], live: readonly OfficeSession[], seats: readonly Seat[], now: number): Agent[] {
    // Resolve desk occupancy on every tick, including for the historical worker count.
    const sessions = live.map((s) => now >= deskReleaseAt(s) ? { ...s, busy: false } : s);
    const busy = sessions.filter((s) => s.busy).sort((a, b) => a.id.localeCompare(b.id));
    const byId = new Map(sessions.map((s) => [s.id, s]));

    // A task may have finished while the office was closed. Use its last activity
    // when available, and never restart an idle timer when a row disappears.
    const agents = prev.map((a) => {
        if (!a.sessionId) return { ...a };
        const session = byId.get(a.sessionId);
        if (session?.busy && session.harness === a.harness) return { ...a };
        const expired = a.lastWorkedAt + IDLE_LEAVE_MS <= now;
        const endedAt = session?.quietSince ?? (expired ? a.lastWorkedAt : now);
        const lastWorkedAt = Math.min(now, Math.max(a.lastWorkedAt, endedAt));
        return { ...a, sessionId: null, lastSessionId: a.sessionId, lastWorkedAt };
    }).filter((a) => departureAt(a) > now);

    const held = new Set(agents.map((a) => a.sessionId).filter(Boolean));
    for (const s of busy) {
        if (held.has(s.id)) continue;
        const resting = agents.filter((a) => !a.sessionId && a.harness === s.harness);
        const free = resting.find((a) => a.lastSessionId === s.id) ?? resting.sort(byRecent)[0];
        if (free) {
            free.sessionId = s.id;
            free.lastSessionId = s.id;
        } else {
            agents.push({ id: newId(s.harness, new Set(agents.map((a) => a.id))), harness: s.harness, sessionId: s.id, lastSessionId: s.id, seatId: null, lastWorkedAt: now });
        }
    }

    // Match saved workers to their own slots first, then count any others
    // against the most recent slots. Only fill the deficit.
    const takenIds = new Set(agents.map((a) => a.id));
    for (const [harness, slots] of peakSlots(sessions, now)) {
        const pool = agents.filter((a) => a.harness === harness);
        const deficit = slots.length - pool.length;
        if (deficit <= 0) continue;
        const represented = new Set(pool.map((a) => a.sessionId ?? a.lastSessionId));
        const missing = slots.filter(({ session }) => !represented.has(session.id));
        for (const { session, end } of missing.slice(-deficit)) {
            const id = newId(harness, takenIds);
            takenIds.add(id);
            agents.push({ id, harness, sessionId: null, lastSessionId: session.id,
                seatId: null, lastWorkedAt: end, ...(session.look && { look: session.look }) });
        }
    }

    const looks = new Map(busy.map((s) => [s.id, s.look]));
    for (const a of agents) {
        if (!a.sessionId) continue;
        const look = looks.get(a.sessionId);
        if (look) a.look = look;
        else delete a.look;
    }

    for (const a of agents) {
        if (isMythicWaifu(lookOf(a), a.id)) a.isMythicWaifu = true;
        else delete a.isMythicWaifu;
    }

    // seats: workers first (desks), then resters (sofas); stable order so nobody swaps places for no reason
    const project = new Map(busy.map((s) => [s.id, s.project]));
    const taken = new Set<string>();
    const order = [...agents].sort((a, b) => a.id.localeCompare(b.id));
    const workers = order.filter((x) => x.sessionId);
    const pools = new Map(workers.map((a) => [a.id, deskPool(seats, project.get(a.sessionId!) ?? null)]));
    const settled = new Set<string>();
    // pinned sessions claim the VIP desks before anyone else, also from a desk they sit at or an unpinned one sitting there
    const pinnedIds = new Set(busy.filter((s) => s.pinned).map((s) => s.id));
    const vips = workers.filter((a) => pinnedIds.has(a.sessionId!)).map((a) => ({ a, pool: vipPool(seats, project.get(a.sessionId!) ?? null) }));
    const claim = (a: Agent, seatId: string) => {
        a.seatId = seatId;
        taken.add(seatId);
        settled.add(a.id);
    };
    for (const { a, pool } of vips) if (a.seatId && !taken.has(a.seatId) && pool.some((s) => s.id === a.seatId)) claim(a, a.seatId);
    for (const { a, pool } of vips) {
        const free = settled.has(a.id) ? null : pickFree(pool, taken, a.sessionId!);
        if (free) claim(a, free);
    }
    // then everyone already at a desk that still fits stays put, so a newcomer never takes a seated agent's desk
    for (const a of workers) {
        if (!settled.has(a.id) && a.seatId && !taken.has(a.seatId) && pools.get(a.id)!.some((s) => s.id === a.seatId)) claim(a, a.seatId);
    }
    // the others take a random free desk among the ones they may use, a VIP desk only when nothing else is left
    for (const a of workers) {
        a.lastWorkedAt = now;
        if (settled.has(a.id)) continue;
        const pool = pools.get(a.id)!;
        a.seatId = pickFree(pool.filter((s) => !s.vip), taken, a.sessionId!) ?? pickFree(pool, taken, a.sessionId!);
        if (a.seatId) taken.add(a.seatId);
    }

    // Lounge capacity only determines who gets a sofa.
    const sofas = seats.filter((s) => s.kind === "rest");
    const resters = order.filter((a) => !a.sessionId);
    const onSofa = (a: Agent) => Boolean(a.seatId && sofas.some((s) => s.id === a.seatId));
    for (const a of resters.filter(onSofa)) taken.add(a.seatId!);
    for (const a of resters.filter((x) => !onSofa(x))) {
        a.seatId = pickFree(sofas, taken, a.id);
        if (a.seatId) taken.add(a.seatId);
    }
    return order;
}

/** Saved pool: tolerant of junk (it comes from local storage). */
export function parseAgents(raw: string | null): Agent[] {
    try {
        const v = JSON.parse(raw ?? "[]");
        if (!Array.isArray(v)) return [];
        return v.filter((a): a is Agent => a && typeof a.id === "string" && typeof a.harness === "string" && typeof a.lastWorkedAt === "number").map((a) => {
            const look = typeof a.look === "string" ? a.look : undefined;
            return {
                id: a.id,
                harness: a.harness,
                ...(look && { look }),
                ...(isMythicWaifu(look ?? a.harness, a.id) && { isMythicWaifu: true }),
                sessionId: typeof a.sessionId === "string" ? a.sessionId : null,
                lastSessionId: typeof a.lastSessionId === "string" ? a.lastSessionId : null,
                seatId: typeof a.seatId === "string" ? a.seatId : null,
                lastWorkedAt: a.lastWorkedAt,
            };
        });
    } catch {
        return [];
    }
}

/** Archiving changes sidebar visibility only. */
export function toOfficeSessions(
    rows: readonly { id: string; status: "needs-you" | "working" | "online" | "offline"; harness: string | null; project: string | null; title: string; archived: boolean; look?: string; pinned?: boolean; createdAt?: number; quietSince?: number; chat?: boolean }[],
    withChats = false,
): OfficeSession[] {
    return rows
        .filter((r) => withChats || !r.chat)
        .map((r) => ({ id: r.id, ...(r.chat && { chat: true }), harness: r.harness ?? "other", project: r.project, busy: r.status !== "offline", working: r.status === "working", needsYou: r.status === "needs-you", title: r.title, ...(r.look && r.look !== (r.harness ?? "other") ? { look: r.look } : {}), ...(r.pinned ? { pinned: true } : {}), ...(r.createdAt === undefined ? {} : { createdAt: r.createdAt }), ...(r.quietSince === undefined ? {} : { quietSince: r.quietSince }) }));
}

/** What floats over an agent: only when something needs a look (or on hover: what it works on). */
export type BubbleKind = "alert" | "nodesk" | "title";
export function bubbleOf(agent: Agent, session: OfficeSession | undefined, hovered: boolean): BubbleKind | null {
    if (!session) return null;
    // resting: nothing to flag, hover still says what it last worked on
    if (!agent.sessionId) return hovered ? "title" : null;
    if (session.needsYou) return "alert";
    if (!agent.seatId) return "nodesk";
    return hovered ? "title" : null;
}
