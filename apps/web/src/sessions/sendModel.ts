/**
 * A message to a running session goes to its agent process first (`session.userMessage.send`),
 * which hands it to the agent whatever mode it runs in (a terminal-started session switches from
 * local to remote on it). Writing it to the server transcript instead reaches nobody when the
 * agent runs locally. When that RPC can't be used at all, committing to the transcript is the
 * fallback; a timeout is not, because the agent may already have taken the message.
 */
export const USER_MESSAGE_RPC = "session.userMessage.send";

const FALLBACK_CODES = new Set(["offline", "RPC_METHOD_NOT_AVAILABLE", "RPC_METHOD_NOT_FOUND", "session_user_message_unhandled"]);

export function canFallBackToCommit(error: unknown): boolean {
    const e = error as { code?: unknown; message?: unknown } | null;
    if (typeof e?.code === "string" && FALLBACK_CODES.has(e.code)) return true;
    const message = typeof e?.message === "string" ? e.message.toLowerCase() : "";
    return message === "method not found" || message.includes("rpc method not available") || message.includes("connect_error");
}

export function isTimeout(error: unknown): boolean {
    const message = (error as { message?: unknown } | null)?.message;
    return typeof message === "string" && /timed out|timeout/i.test(message);
}

/**
 * Whether the running agent can accept a message mid-turn without interrupting.
 * Returns `false` only when `agentState.capabilities` explicitly reports `inFlightSteerSupported: false`
 * (or `inFlightSteer: false`); defaults to `true` when unreported.
 */
export function supportsInFlightSteer(agentState: string | null | undefined): boolean {
    if (!agentState) return true;
    try {
        const parsed = JSON.parse(agentState) as { capabilities?: { inFlightSteerSupported?: unknown; inFlightSteer?: unknown } } | null;
        const caps = parsed && typeof parsed === "object" ? parsed.capabilities : null;
        if (!caps || typeof caps !== "object") return true;
        if (typeof caps.inFlightSteerSupported === "boolean") return caps.inFlightSteerSupported;
        if (typeof caps.inFlightSteer === "boolean") return caps.inFlightSteer;
        return true;
    } catch {
        return true;
    }
}
