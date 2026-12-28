import type { MessageKey } from "@/i18n";
import { departureAt, type Agent, type OfficeSession } from "./agentsModel";

export type Stay = { kind: "active" | "open" | "leaving" } | { kind: "resting"; ms: number };

export function stayOf(agent: Agent, session: Pick<OfficeSession, "working" | "needsYou"> | undefined, departing: boolean, now: number): Stay {
    if (departing) return { kind: "leaving" };
    if (agent.sessionId) return { kind: session?.working || session?.needsYou ? "active" : "open" };
    const ms = departureAt(agent) - now;
    return ms > 0 ? { kind: "resting", ms } : { kind: "leaving" };
}

export function stayText(stay: Stay, t: (key: MessageKey) => string): string {
    if (stay.kind === "active") return t("agentStaysActive");
    if (stay.kind === "open") return t("agentStaysOpen");
    if (stay.kind !== "resting" || stay.ms <= 0) return t("agentLeavingNow");

    const seconds = Math.ceil(stay.ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const parts: string[] = [];
    if (minutes >= 60) parts.push(t("agentHours").replace("{n}", String(Math.floor(minutes / 60))));
    if (minutes) parts.push(t("agentMinutes").replace("{n}", String(minutes % 60).padStart(minutes >= 60 ? 2 : 1, "0")));
    if (minutes < 10 && seconds % 60) parts.push(t("agentSeconds").replace("{n}", String(seconds % 60)));
    return t("agentLeavesIn").replace("{time}", parts.join(" "));
}
