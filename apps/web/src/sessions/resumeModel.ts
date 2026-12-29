import { CHAT_DIR, chatDirectory, isChatPath } from "./chatModel";

type Rec = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Preserve the workspace and chat folder under the destination machine's home. */
export function chatTargetPath(path: string | undefined, home: string | null | undefined) {
    if (!home || !path || !isChatPath(path)) return path;
    const normalized = path.replaceAll("\\", "/");
    const marker = `/${CHAT_DIR}/`;
    const relative = normalized.slice(normalized.indexOf(marker) + marker.length);
    const base = chatDirectory(home, "");
    return base + (base.endsWith("\\") ? relative.replaceAll("/", "\\") : relative);
}

/**
 * How an inactive session can be brought back. Each built-in agent persists its own
 * session id as `<agentId>SessionId` (claudeSessionId, codexSessionId, ...); without it
 * the agent has no context to restore. The daemon fills the rest from the saved metadata.
 */
export type ResumePlan = { kind: "resumable"; machineId: string; params: Rec } | { kind: "not-resumable" };

export function resumePlan(sessionId: string, meta: Rec, chatAgent?: string, importedId?: string, chatMachineId?: string): ResumePlan {
    const chat = isChatPath(str(meta.path));
    const agentId = (chat && str(chatAgent)) || str(meta.flavor);
    const machineId = (chat && str(chatMachineId)) || str(meta.machineId);
    const directory = str(meta.path);
    if (!agentId || agentId.includes(":") || !machineId || !directory) return { kind: "not-resumable" };
    const localId = machineId === str(meta.machineId) ? str(meta[`${agentId}SessionId`]) : null;
    const vendorId = localId ?? (chat ? str(importedId) : null);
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
