// Agents talking to each other in the Hive: which tool calls reach another session, and the path the message flies
// from one desk to the other. Pure; the art is in flightArt.ts.

import { buildTranscript } from "@/transcript/transcriptModel";

export type AgentCallKind = "message" | "spawn" | "inspect";
export type AgentCall = { kind: AgentCallKind; label: string; to: string | null };

/** `to` is null when nobody knows the other session (yet): the flight then heads for the entry door. */
export type MessageFlight = { key: string; from: string; to: string | null; kind: AgentCallKind; label: string; at: number };

export type ToolCall = { callId: string; name: string; input: unknown };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

const CALLS: Record<string, { kind: AgentCallKind; label: string }> = {
    session_message_send: { kind: "message", label: "ping!" },
    session_spawn_new: { kind: "spawn", label: "spawn!" },
    session_status_get: { kind: "inspect", label: "check" },
    session_work_state_get: { kind: "inspect", label: "check" },
    session_messages_recent_get: { kind: "inspect", label: "check" },
    session_transcript_get: { kind: "inspect", label: "check" },
    session_events_get: { kind: "inspect", label: "check" },
    session_stop: { kind: "inspect", label: "stop!" },
};

function parsed(v: unknown): unknown {
    if (typeof v !== "string") return v;
    try {
        return JSON.parse(v);
    } catch {
        return null;
    }
}

/** Reads a haloHive tool call aimed at another session, called directly or through `action_execute`. */
export function agentCall(name: string, input: unknown): AgentCall | null {
    let tool = name.replace(/^(mcp__halohive__|halohive__|halohive_)/, "");
    let args = parsed(input);
    if (tool === "action_execute") {
        if (!isRec(args) || typeof args.actionId !== "string") return null;
        tool = args.actionId.replace(/\./g, "_");
        args = parsed(args.input);
    }
    const call = Object.hasOwn(CALLS, tool) ? CALLS[tool]! : null;
    if (!call) return null;
    const to = call.kind !== "spawn" && isRec(args) && typeof args.sessionId === "string" ? args.sessionId.trim() : "";
    return { ...call, to: to || null };
}

/** Every tool call in one stored message. */
export function toolCallsIn(id: string, seq: number, content: unknown): ToolCall[] {
    return buildTranscript([{ id, seq, content }]).items.flatMap((i) => (i.kind === "tool" ? [{ callId: i.callId, name: i.name, input: i.input }] : []));
}

/** The result of call `callId` when this message carries it. Results come in a later message than their call, so the
 *  transcript reader is handed a stand-in for the call. */
export function toolResultIn(callId: string, content: unknown): { text: string; isError: boolean } | null {
    const call = { t: "plain", v: { role: "agent", content: { type: "acp", data: { type: "tool-call", callId, name: "tool" } } } };
    const item = buildTranscript([{ id: "call", seq: 0, content: call }, { id: "result", seq: 1, content }]).items.find((i) => i.kind === "tool" && i.callId === callId);
    return item?.kind === "tool" ? item.result : null;
}

/** The session a spawn made, from its result text (JSON, possibly wrapped in more JSON); null when it failed. */
export function spawnedSession(result: { text: string; isError: boolean }, from: string): string | null {
    if (result.isError || /\\*"ok\\*"\s*:\s*false/.test(result.text)) return null;
    for (const m of result.text.matchAll(/\\*"sessionId\\*"\s*:\s*\\*"([^"\\]+)/g)) if (m[1] !== from) return m[1]!;
    return null;
}

/** Agents that poll each other would fill the room with checks; a repeat this soon (ms) after the last is dropped. */
export const COOLDOWN_MS: Record<AgentCallKind, number> = { message: 600, spawn: 0, inspect: 8000 };
/** Flights remembered, also to recognise a call that is delivered twice. */
export const FLIGHTS_KEPT = 40;

/** Adds a flight once per call, unless the same pair just had one of its kind. */
export function addFlight(list: readonly MessageFlight[], flight: MessageFlight): readonly MessageFlight[] {
    if (flight.from === flight.to || list.some((f) => f.key === flight.key)) return list;
    const again = (f: MessageFlight) => f.from === flight.from && f.to === flight.to && f.label === flight.label && flight.at - f.at < COOLDOWN_MS[flight.kind];
    return list.some(again) ? list : [...list, flight].slice(-FLIGHTS_KEPT);
}

// ---- the way there ----

export const FLIGHT_MS = 1200;
export const ARRIVAL_MS = 1500;

export type FlightPhase = { phase: "fly" | "arrive"; t: number };

/** Where a flight is at `now`: under way (t eased 0..1), landed (t 0..1 through the reaction), or null. */
export function flightPhase(at: number, now: number): FlightPhase | null {
    const age = now - at;
    if (age < 0 || age >= FLIGHT_MS + ARRIVAL_MS) return null;
    if (age >= FLIGHT_MS) return { phase: "arrive", t: (age - FLIGHT_MS) / ARRIVAL_MS };
    const t = age / FLIGHT_MS;
    return { phase: "fly", t: t * t * (3 - 2 * t) };
}

export type Pt = { x: number; y: number };
/** A quadratic curve in art pixels. */
export type Arc = { from: Pt; via: Pt; to: Pt };

/** Highest point an arc may reach: the canvas ends at the top of the room. */
const CEILING = 8;

/** A lob between two points: higher when further, and bowed sideways when one is above the other. */
export function arcBetween(from: Pt, to: Pt): Arc {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(90, Math.max(20, dist * 0.5));
    const steep = dist ? Math.abs(dy) / dist : 0;
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const y = mid.y - lift * (1 - steep * 0.7);
    // the curve's middle lies halfway between the chord's and `via`
    return { from, via: { x: mid.x + (dx < 0 ? -1 : 1) * lift * steep * 0.8, y: Math.max(y, 2 * CEILING - mid.y) }, to };
}

export function arcAt({ from, via, to }: Arc, t: number): Pt {
    const u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * via.x + t * t * to.x, y: u * u * from.y + 2 * u * t * via.y + t * t * to.y };
}

/** Direction of travel at `t` (not normalised). */
export function arcHeading({ from, via, to }: Arc, t: number): Pt {
    return { x: (1 - t) * (via.x - from.x) + t * (to.x - via.x), y: (1 - t) * (via.y - from.y) + t * (to.y - via.y) };
}

/** Points about `step` px apart along an arc, for the dashes. */
export function arcDots(arc: Arc, step: number): { t: number; p: Pt }[] {
    const length = (Math.hypot(arc.via.x - arc.from.x, arc.via.y - arc.from.y) + Math.hypot(arc.to.x - arc.via.x, arc.to.y - arc.via.y) + Math.hypot(arc.to.x - arc.from.x, arc.to.y - arc.from.y)) / 2;
    const n = Math.max(1, Math.round(length / step));
    return Array.from({ length: n + 1 }, (_, i) => ({ t: i / n, p: arcAt(arc, i / n) }));
}

/** Both ends of a flight. Someone who is not in the room is reached through the door; `met` = a real agent receives it. */
export function flightEnds(flight: MessageFlight, places: ReadonlyMap<string, Pt>, door: Pt): { from: Pt; to: Pt; met: boolean } | null {
    const from = places.get(flight.from);
    const to = flight.to ? places.get(flight.to) : undefined;
    if (!from && !to) return null;
    return { from: from ?? door, to: to ?? door, met: to !== undefined };
}

/** What the receiver says when it lands. */
export const REACTION: Record<AgentCallKind, string> = { message: "📨 got it!", spawn: "👋 hi!", inspect: "👀" };
