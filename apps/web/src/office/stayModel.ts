// How long an agent stays in the Hive, for its card. There is no clock on it until it is on its way out: at work it
// stays as long as its session is open, resting it stays until enough others came to rest after it (`assignAgents`).
// The one real countdown is the walk to the door. Pure.

import type { MessageKey } from "@/i18n";
import { formatDuration } from "@/sessions/runsModel";
import { restersUntilOut, type Agent, type OfficeSession } from "./agentsModel";
import type { Seat } from "./officeModel";
import { secondsToGo, type Walker } from "./walkModel";

export type Stay =
    /** Working, or waiting for the user. */
    | { kind: "active" }
    /** Nothing to do, but its session is open. */
    | { kind: "open" }
    /** Its session ended: it goes home once `more` others came to rest after it. */
    | { kind: "resting"; more: number }
    /** On its way out: through the door in `ms`. */
    | { kind: "leaving"; ms: number };

export function stayOf(agent: Agent, session: Pick<OfficeSession, "working" | "needsYou"> | undefined, agents: readonly Agent[], seats: readonly Seat[], walker: Walker | undefined): Stay {
    if (walker?.goal.kind === "leave") return { kind: "leaving", ms: secondsToGo(walker) * 1000 };
    if (agent.sessionId) return { kind: session?.working || session?.needsYou ? "active" : "open" };
    const more = restersUntilOut(agents, seats, agent.id);
    // already out of the pool, but not turned to the door yet
    return more === null ? { kind: "leaving", ms: 0 } : { kind: "resting", more };
}

export function stayText(stay: Stay, t: (key: MessageKey) => string): string {
    if (stay.kind === "active") return t("agentStaysActive");
    if (stay.kind === "open") return t("agentStaysOpen");
    if (stay.kind === "resting" && stay.more <= 1) return t("agentStaysNext");
    if (stay.kind === "resting") return t("agentStaysResting").replace("{n}", String(stay.more));
    // rounded up, so it reaches zero when the agent is really gone
    const s = Math.ceil(stay.ms / 1000);
    return s <= 1 ? t("agentLeavingNow") : t("agentLeavesIn").replace("{time}", formatDuration(s * 1000));
}
