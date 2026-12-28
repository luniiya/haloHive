// What the Hive shows of the tool calls streaming in: messages flying between agents, and what each agent is doing
// right now ("editing", "running"). Pure: the store feeds it every new message.

import { addFlight, agentCall, spawnedSession, toolCallsIn, toolResultIn, type MessageFlight } from "./messageFlightModel";
import { toolVerb } from "./particlesModel";

export type ActivityKind = "editing" | "running" | "reading" | "web" | "messaging" | "spawning";

/** A session's latest tool call. `kind` is null for tools without a badge; `doneAt` is set once its result is in. */
export type ToolActivity = { callId: string; kind: ActivityKind | null; doneAt: number | null };

export type OfficeLive = {
    flights: readonly MessageFlight[];
    activity: Readonly<Record<string, ToolActivity>>;
    /** Spawn calls still waiting for the new session's id: call id -> the session that asked. */
    spawning: Readonly<Record<string, string>>;
};

export const NO_LIVE: OfficeLive = { flights: [], activity: {}, spawning: {} };

/** A badge stays this long after its call finished, so quick calls can be read and a series does not flicker. */
export const BADGE_LINGER_MS = 5000;

const KINDS: Record<string, ActivityKind> = {
    EDIT: "editing", WRITE: "editing", RUN: "running", READ: "reading", SEARCH: "reading", WEB: "web",
    MESSAGE: "messaging", STOP: "messaging", CHECK: "reading", SPAWN: "spawning",
};

export function activityKind(name: string, input: unknown): ActivityKind | null {
    // not TaskCreate, TaskUpdate and such: those keep a to-do list
    if (/^(task|agent|spawn_?agent)$/i.test(name)) return "spawning";
    return KINDS[toolVerb(name, input) ?? ""] ?? null;
}

/** The badge to show at `now`, or null once the call is long done. */
export function badgeAt(a: ToolActivity | undefined, now: number): ActivityKind | null {
    return a && (a.doneAt === null || now - a.doneAt < BADGE_LINGER_MS) ? a.kind : null;
}

/**
 * Takes in one message of session `sid`. `live` is false for messages caught up after being offline: they update the
 * badges, but a message sent a while ago does not fly now. Returns the same object when nothing changed.
 */
export function trackMessage(prev: OfficeLive, sid: string, msg: { id: string; seq: number; content: unknown }, now: number, live = true): OfficeLive {
    let { flights, activity, spawning } = prev;

    for (const [callId, from] of Object.entries(spawning)) {
        if (from !== sid) continue;
        const result = toolResultIn(callId, msg.content);
        if (!result) continue;
        const { [callId]: _done, ...rest } = spawning;
        spawning = rest;
        const to = spawnedSession(result, sid);
        if (to && live) flights = addFlight(flights, { key: callId, from: sid, to, kind: "spawn", label: "spawn!", at: now });
    }
    const open = activity[sid];
    if (open && open.doneAt === null && toolResultIn(open.callId, msg.content)) activity = { ...activity, [sid]: { ...open, doneAt: now } };

    for (const { callId, name, input } of toolCallsIn(msg.id, msg.seq, msg.content)) {
        if (activity[sid]?.callId !== callId) activity = { ...activity, [sid]: { callId, kind: activityKind(name, input), doneAt: null } };
        const call = agentCall(name, input);
        if (call?.kind === "spawn") spawning = { ...spawning, [callId]: sid };
        // without a target the call is about the caller itself
        else if (call?.to && live) flights = addFlight(flights, { key: callId, from: sid, to: call.to, kind: call.kind, label: call.label, at: now });
    }
    return flights === prev.flights && activity === prev.activity && spawning === prev.spawning ? prev : { flights, activity, spawning };
}
