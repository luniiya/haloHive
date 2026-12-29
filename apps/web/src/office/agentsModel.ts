// Who is in the office and where they go: an agent sits at a desk as long as its session is open (typing while it
// works, asleep at the desk once it has waited a while for a new message). When the session ends, the agent walks to the rest area and stays there (on a sofa, else standing around)
// for up to a day (two for mythics). If the lounge fills up, the longest idle agents leave first.

import { isMythicWaifu } from "./waifuModel";
import type { Seat } from "./officeModel";

/** A session as the office sees it. `busy` = it holds a desk (the session is open); `working` = typing away right now;
 *  `pinned` = it gets the VIP desks first. */
export type OfficeSession = { id: string; harness: string; project: string | null; busy: boolean; working: boolean; needsYou: boolean; title: string; pinned?: boolean;
    /** The mascot of its model, when that is not the harness's own (`resolveChibiFlavor`). */
    look?: string;
    /** When something last happened in it, if known: it falls asleep a while after (sleepModel). */
    quietSince?: number };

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
    /** Updated while working, then fixed at session end for the entire rest. */
    lastWorkedAt: number;
};

/** How many resting agents may stand around without a sofa before the oldest go home. */
export const EXTRA_RESTERS = 3;
export const IDLE_LEAVE_MS = 24 * 60 * 60 * 1000;

export const departureAt = (agent: Agent) => agent.sessionId ? Infinity : agent.lastWorkedAt + IDLE_LEAVE_MS * (agent.isMythicWaifu ? 2 : 1);

/** The mascot id an agent (or whoever works on a session) is drawn as. */
export const lookOf = (a: Pick<Agent, "harness" | "look">): string => a.look ?? a.harness;

/** Those with nothing to do, in the order they may stay: the longest idle are at the end, and go home first. */
const restersInOrder = (agents: readonly Agent[]) => agents.filter((a) => !a.sessionId).sort(byRecent);
/** How many of them may stay: as many as the sofas hold plus a few standing. */
const restRoom = (seats: readonly Seat[]) => seats.filter((s) => s.kind === "rest").length + EXTRA_RESTERS;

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

/**
 * Next office state from the previous agents and the live sessions. Pure: same input, same output.
 * A new task goes to the agent that last worked on that session, else the most recently busy rester of the
 * same harness and look, else a newcomer. Everyone at work looks like the model their session runs now.
 */
export function assignAgents(prev: readonly Agent[], sessions: readonly OfficeSession[], seats: readonly Seat[], now: number): Agent[] {
    const busy = sessions.filter((s) => s.busy).sort((a, b) => a.id.localeCompare(b.id));
    const busyIds = new Set(busy.map((s) => s.id));

    // agents whose task is done (or whose session ended) go rest, remembering when and what they last worked on
    const agents = prev.filter((a) => departureAt(a) > now).map((a) => (a.sessionId && !busyIds.has(a.sessionId) ? { ...a, sessionId: null, lastSessionId: a.sessionId, lastWorkedAt: now } : { ...a }));

    const held = new Set(agents.map((a) => a.sessionId).filter(Boolean));
    for (const s of busy) {
        if (held.has(s.id)) continue;
        const resting = agents.filter((a) => !a.sessionId && a.harness === s.harness);
        const free = resting.find((a) => a.lastSessionId === s.id) ?? resting.filter((a) => lookOf(a) === lookOf(s)).sort(byRecent)[0];
        if (free) {
            free.sessionId = s.id;
            free.lastSessionId = s.id;
        } else {
            agents.push({ id: newId(s.harness, new Set(agents.map((a) => a.id))), harness: s.harness, sessionId: s.id, lastSessionId: s.id, seatId: null, lastWorkedAt: now });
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

    // resters: only as many as there is room for; the longest idle go home
    const sofas = seats.filter((s) => s.kind === "rest");
    const keep = new Set(
        restersInOrder(agents)
            .slice(0, restRoom(seats))
            .map((a) => a.id),
    );
    const staying = agents.filter((a) => a.sessionId || a.isMythicWaifu || keep.has(a.id));
    // a rester keeps its sofa spot; one coming from a desk then takes a free sofa spot, else stands
    const resters = order.filter((x) => !x.sessionId && (x.isMythicWaifu || keep.has(x.id)));
    const onSofa = (a: Agent) => Boolean(a.seatId && sofas.some((s) => s.id === a.seatId));
    for (const a of resters.filter(onSofa)) taken.add(a.seatId!);
    for (const a of resters.filter((x) => !onSofa(x))) {
        a.seatId = pickFree(sofas, taken, a.id);
        if (a.seatId) taken.add(a.seatId);
    }
    return staying.sort((a, b) => a.id.localeCompare(b.id));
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

/** The office view of the live sessions: archived ones and chats are left out, the harness comes from the flavor. Every
 *  open session keeps its desk, idle ones too; only ended sessions give it up. */
export function toOfficeSessions(
    rows: readonly { id: string; status: "needs-you" | "working" | "online" | "offline"; harness: string | null; project: string | null; title: string; archived: boolean; look?: string; pinned?: boolean; quietSince?: number; chat?: boolean }[],
): OfficeSession[] {
    return rows
        .filter((r) => !r.archived && !r.chat)
        .map((r) => ({ id: r.id, harness: r.harness ?? "other", project: r.project, busy: r.status !== "offline", working: r.status === "working", needsYou: r.status === "needs-you", title: r.title, ...(r.look && r.look !== (r.harness ?? "other") ? { look: r.look } : {}), ...(r.pinned ? { pinned: true } : {}), ...(r.quietSince === undefined ? {} : { quietSince: r.quietSince }) }));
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
