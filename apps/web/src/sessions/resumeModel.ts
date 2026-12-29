import { isChatPath } from "./chatModel";

type Rec = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * How an inactive session can be brought back. Each built-in agent persists its own
 * session id as `<agentId>SessionId` (claudeSessionId, codexSessionId, ...); without it
 * the agent has no context to restore. The daemon fills the rest from the saved metadata.
 */
export type ResumePlan = { kind: "resumable"; machineId: string; params: Rec } | { kind: "not-resumable" };

export function resumePlan(sessionId: string, meta: Rec, chatAgent?: string, importedId?: string): ResumePlan {
    const chat = isChatPath(str(meta.path));
    const agentId = (chat && str(chatAgent)) || str(meta.flavor);
    const machineId = str(meta.machineId);
    const directory = str(meta.path);
    if (!agentId || agentId.includes(":") || !machineId || !directory) return { kind: "not-resumable" };
    const vendorId = str(meta[`${agentId}SessionId`]) ?? (chat ? str(importedId) : null);
    if (!vendorId && !chat) return { kind: "not-resumable" };
    return {
        kind: "resumable",
        machineId,
        params: {
            type: "resume-session",
            sessionId,
            directory,
            backendTarget: { kind: "builtInAgent", agentId },
            ...(vendorId ? { resume: vendorId } : {}),
        },
    };
}

/** Reads the daemon's answer to a resume request: null when it worked, else the error text. */
export function resumeError(result: unknown): string | null {
    if (!result || typeof result !== "object") return "";
    const r = result as Rec;
    if (r.type === "success") return null;
    return str(r.errorMessage) ?? str(r.error) ?? "";
}
