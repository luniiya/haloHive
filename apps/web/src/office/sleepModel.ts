// When an agent nods off, and how it breathes once it has. Pure, from the clock, so every screen agrees.

import type { Agent, OfficeSession } from "./agentsModel";

/** An agent with nothing to do for this long falls asleep wherever it sits. */
export const SLEEP_AFTER_MS = 5 * 60 * 1000;
/** One slow breath, in and out. */
export const BREATH_MS = 4000;

/** When the agent last had something to do; null while it is busy or waiting for the user. An open session that does
 *  not say (a visitor's view of the Hive gets no times) counts as idle for ages. */
export function idleSince(agent: Pick<Agent, "sessionId" | "lastWorkedAt">, session: Pick<OfficeSession, "working" | "needsYou" | "quietSince"> | undefined): number | null {
    if (!agent.sessionId) return agent.lastWorkedAt;
    if (session?.working || session?.needsYou) return null;
    return session?.quietSince ?? 0;
}

export function isAsleep(agent: Parameters<typeof idleSince>[0], session: Parameters<typeof idleSince>[1], now: number): boolean {
    const since = idleSince(agent, session);
    return since !== null && now - since >= SLEEP_AFTER_MS;
}

/** 1 while the chest is up, 0 while it is down. `phase` (ms) keeps a room full of sleepers out of step. */
export const breathAt = (now: number, phase = 0): 0 | 1 => ((((now + phase) % BREATH_MS) + BREATH_MS) % BREATH_MS < BREATH_MS / 2 ? 1 : 0);
