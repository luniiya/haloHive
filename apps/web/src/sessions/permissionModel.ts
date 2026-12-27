/** Pending tool permission requests in a session's agentState, and the answers we send back. */

export type PermissionRequest = {
    id: string;
    occurrenceId?: string;
    tool: string;
    args: unknown;
    createdAt: number;
};

export type AskQuestion = {
    question: string;
    header?: string;
    multiSelect: boolean;
    options: { label: string; description?: string }[];
};

export type PermissionDecision = {
    id: string;
    occurrenceId?: string;
    approved: boolean;
    decision?: "approved" | "approved_for_session" | "denied" | "abort";
    answers?: Record<string, string>;
};

const LEGACY_METHOD = "permission";
const OCCURRENCE_METHOD = "session.permission.respondToOccurrence.v1";

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Requests still waiting for an answer, oldest first. */
export function pendingRequests(agentState: string | null | undefined): PermissionRequest[] {
    if (!agentState) return [];
    let state: unknown;
    try {
        state = JSON.parse(agentState);
    } catch {
        return [];
    }
    if (!isObject(state) || !isObject(state.requests)) return [];
    const out: PermissionRequest[] = [];
    for (const [id, raw] of Object.entries(state.requests)) {
        if (!isObject(raw) || typeof raw.tool !== "string") continue;
        out.push({
            id,
            occurrenceId: typeof raw.occurrenceId === "string" ? raw.occurrenceId : undefined,
            tool: raw.tool,
            args: raw.arguments,
            createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
        });
    }
    return out.sort((a, b) => a.createdAt - b.createdAt);
}

/** The questions of an AskUserQuestion request, or null for any other tool. */
export function askQuestions(req: PermissionRequest): AskQuestion[] | null {
    if (req.tool !== "AskUserQuestion" || !isObject(req.args) || !Array.isArray(req.args.questions)) return null;
    const questions: AskQuestion[] = [];
    for (const q of req.args.questions) {
        if (!isObject(q) || typeof q.question !== "string" || !Array.isArray(q.options)) continue;
        questions.push({
            question: q.question,
            header: typeof q.header === "string" ? q.header : undefined,
            multiSelect: q.multiSelect === true,
            options: q.options
                .filter((o): o is Record<string, unknown> => isObject(o) && typeof o.label === "string")
                .map((o) => ({ label: o.label as string, description: typeof o.description === "string" ? o.description : undefined })),
        });
    }
    return questions.length ? questions : null;
}

export function decide(req: PermissionRequest, action: "allow" | "allow-session" | "deny"): PermissionDecision {
    const base = { id: req.id, ...(req.occurrenceId ? { occurrenceId: req.occurrenceId } : {}) };
    if (action === "deny") return { ...base, approved: false, decision: "denied" };
    return { ...base, approved: true, decision: action === "allow-session" ? "approved_for_session" : "approved" };
}

/** Answers keyed by question text; several picks are joined with ", " as the CLI expects. */
export function answer(req: PermissionRequest, picks: Record<string, string[]>): PermissionDecision {
    const answers: Record<string, string> = {};
    for (const [question, labels] of Object.entries(picks)) if (labels.length) answers[question] = labels.join(", ");
    return { id: req.id, ...(req.occurrenceId ? { occurrenceId: req.occurrenceId } : {}), approved: true, answers };
}

export const allAnswered = (questions: AskQuestion[], picks: Record<string, string[]>) =>
    questions.every((q) => (picks[q.question]?.length ?? 0) > 0);

export function togglePick(picks: Record<string, string[]>, q: AskQuestion, label: string): Record<string, string[]> {
    const current = picks[q.question] ?? [];
    if (!q.multiSelect) return { ...picks, [q.question]: [label] };
    return { ...picks, [q.question]: current.includes(label) ? current.filter((l) => l !== label) : [...current, label] };
}

/** RPC method on the session: the occurrence-bound one when the request carries an occurrence id. */
export const decisionMethod = (d: PermissionDecision) => (d.occurrenceId ? OCCURRENCE_METHOD : LEGACY_METHOD);
