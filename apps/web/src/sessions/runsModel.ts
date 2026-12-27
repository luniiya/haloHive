/** Sub-agent runs of a session (review / plan / delegate), driven through the execution.run.* session RPCs. */

export type RunIntent = "review" | "plan" | "delegate";
export const RUN_INTENTS: readonly RunIntent[] = ["review", "plan", "delegate"];

export type RunStatus = "running" | "succeeded" | "failed" | "cancelled" | "timeout";

export type RunState = {
    runId: string;
    intent: string;
    backendTarget?: { kind?: string; agentId?: string; [k: string]: unknown };
    display?: { title?: string; participantLabel?: string };
    status: RunStatus;
    runClass?: string;
    turnInFlight?: boolean;
    permissionMode?: string;
    startedAtMs: number;
    finishedAtMs?: number;
    error?: { code: string; message?: string };
};

export type RunRow = {
    id: string;
    intent: string;
    agent: string;
    title: string | null;
    status: RunStatus;
    active: boolean;
    startedAt: number;
    finishedAt: number | null;
    error: string | null;
};

/** Same rule as the protocol's isExecutionRunActive: an idle long-lived run is not "working". */
export function isRunActive(r: Pick<RunState, "status" | "runClass" | "turnInFlight">): boolean {
    return r.status === "running" && (r.runClass !== "long_lived" || r.turnInFlight !== false);
}

export function agentOfRun(r: Pick<RunState, "backendTarget">): string {
    const b = r.backendTarget;
    if (!b) return "";
    if (typeof b.agentId === "string") return b.agentId;
    for (const k of ["backendId", "catalogId", "id"]) if (typeof b[k] === "string") return b[k] as string;
    return b.kind ?? "";
}

/** Running first, then newest first. */
export function runRows(runs: readonly RunState[]): RunRow[] {
    return runs
        .map((r) => ({
            id: r.runId,
            intent: r.intent,
            agent: agentOfRun(r),
            title: r.display?.title?.trim() || null,
            status: r.status,
            active: isRunActive(r),
            startedAt: r.startedAtMs,
            finishedAt: r.finishedAtMs ?? null,
            error: r.error ? r.error.message || r.error.code : null,
        }))
        .sort((a, b) => Number(b.status === "running") - Number(a.status === "running") || b.startedAt - a.startedAt);
}

/** "12s", "4m 05s", "1h 02m". */
export function formatDuration(ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** Read-only for review and plan, write access for delegate (the defaults the action executor uses). */
export const defaultPermission = (intent: RunIntent) => (intent === "delegate" ? "workspace_write" : "read_only");

/** The execution.run.start request the old launcher sends for each intent. */
export function runStartRequest(p: { intent: RunIntent; agent: string; instructions: string; sessionId: string }): Record<string, unknown> {
    const review = p.intent === "review";
    return {
        intent: p.intent,
        backendTarget: { kind: "builtInAgent", agentId: p.agent },
        instructions: p.instructions.trim(),
        permissionMode: defaultPermission(p.intent),
        retentionPolicy: review ? "resumable" : "ephemeral",
        runClass: "bounded",
        // reviews stream their progress into the parent session
        ioMode: review ? "streaming" : "request_response",
        launchOrigin: { kind: "session", sessionId: p.sessionId },
    };
}

/** Plan and delegate need instructions; a review can run with none (it reviews the pending changes). */
export const canStart = (intent: RunIntent, agent: string, instructions: string) => !!agent && (intent === "review" || instructions.trim().length > 0);

/** Something readable from execution.run.get's latestToolResult, which is free-form per backend. */
export function resultText(v: unknown): string | null {
    if (v == null) return null;
    if (typeof v === "string") return v.trim() || null;
    if (Array.isArray(v)) {
        const parts = v.map(resultText).filter(Boolean);
        return parts.length ? parts.join("\n\n") : null;
    }
    if (typeof v === "object") {
        const o = v as Record<string, unknown>;
        for (const k of ["text", "summary", "output", "result", "content", "message"]) {
            const t = resultText(o[k]);
            if (t) return t;
        }
        return JSON.stringify(v, null, 2);
    }
    return String(v);
}

/** A run from the machine-wide registry (`daemon.executionRuns.list`): also names its session. */
export type MachineRunEntry = RunState & { happySessionId: string; summary?: string };
export type MachineRunRow = RunRow & { sessionId: string; summary: string | null };

/** Machine runs in the same order as runRows; the registry is best-effort, so entries without a session are dropped. */
export function machineRunRows(entries: readonly MachineRunEntry[]): MachineRunRow[] {
    const byId = new Map<string, MachineRunEntry>();
    for (const e of entries) if (typeof e.happySessionId === "string" && e.happySessionId && !byId.has(e.runId)) byId.set(e.runId, e);
    return runRows([...byId.values()]).map((r) => {
        const e = byId.get(r.id)!;
        return { ...r, sessionId: e.happySessionId, summary: e.summary?.trim() || null };
    });
}
