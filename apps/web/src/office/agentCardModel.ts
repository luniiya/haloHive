/** What clicking an agent shows: the conversation of one that is busy, else who it is. */
export type Mood = "needsYou" | "working" | "idle" | "asleep" | "resting";

export function agentMood(agent: { sessionId: string | null }, session: { working: boolean; needsYou: boolean }, asleep = false): Mood {
    if (!agent.sessionId) return "resting";
    if (session.needsYou) return "needsYou";
    if (session.working) return "working";
    return asleep ? "asleep" : "idle";
}

/** A phone always gets the card (as a popup); there is no room for a conversation beside the office. */
export const showsConversation = (mood: Mood, phone: boolean) => !phone && (mood === "working" || mood === "needsYou");
