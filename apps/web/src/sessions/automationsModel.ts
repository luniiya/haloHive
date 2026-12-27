/** Scheduled agent runs: the server keeps the schedule, a machine's daemon claims each due run and starts a session. */

import type { PermissionMode } from "./controlsModel";

export type AutomationSchedule = { kind: "manual" | "interval" | "cron"; everyMs?: number | null; scheduleExpr?: string | null; timezone?: string | null };

export type Automation = {
    id: string;
    name: string;
    description: string | null;
    enabled: boolean;
    schedule: AutomationSchedule;
    targetType: "new_session" | "existing_session";
    templateCiphertext: string;
    nextRunAt: number | null;
    lastRunAt: number | null;
    createdAt: number;
    updatedAt: number;
    assignments: { machineId: string; enabled: boolean; priority: number }[];
};

export type AutomationRunState = "queued" | "claimed" | "running" | "succeeded" | "failed" | "cancelled" | "expired";

export type AutomationRun = {
    id: string;
    automationId: string;
    state: AutomationRunState;
    scheduledAt: number;
    startedAt: number | null;
    finishedAt: number | null;
    claimedByMachineId: string | null;
    errorCode: string | null;
    errorMessage: string | null;
    producedSessionId: string | null;
    createdAt: number;
};

export type IntervalUnit = "minutes" | "hours" | "days";
const UNIT_MS: Record<IntervalUnit, number> = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };

export type ScheduleDraft = { kind: "manual" } | { kind: "interval"; every: number; unit: IntervalUnit } | { kind: "cron"; expr: string };

export type AutomationDraft = {
    name: string;
    machineId: string;
    directory: string;
    agent: string;
    permissionMode: PermissionMode;
    prompt: string;
    schedule: ScheduleDraft;
    enabled: boolean;
};

/** "every 90 minutes" stays in minutes; "every 120 minutes" reads as 2 hours. */
export function intervalParts(everyMs: number): { every: number; unit: IntervalUnit } {
    for (const unit of ["days", "hours"] as const) if (everyMs >= UNIT_MS[unit] && everyMs % UNIT_MS[unit] === 0) return { every: everyMs / UNIT_MS[unit], unit };
    return { every: Math.max(1, Math.round(everyMs / UNIT_MS.minutes)), unit: "minutes" };
}

export function scheduleDraft(s: AutomationSchedule): ScheduleDraft {
    if (s.kind === "interval" && s.everyMs) return { kind: "interval", ...intervalParts(s.everyMs) };
    if (s.kind === "cron" && s.scheduleExpr) return { kind: "cron", expr: s.scheduleExpr };
    return { kind: "manual" };
}

export function scheduleBody(d: ScheduleDraft, timezone: string): Record<string, unknown> {
    if (d.kind === "interval") return { kind: "interval", everyMs: Math.round(d.every) * UNIT_MS[d.unit], timezone };
    if (d.kind === "cron") return { kind: "cron", scheduleExpr: d.expr.trim().replace(/\s+/g, " "), timezone };
    return { kind: "manual" };
}

/** Five cron fields, each made of digits, `*`, `/`, `-` and `,` (the server does the real check). */
export const looksLikeCron = (expr: string) => /^([\d*/,-]+\s+){4}[\d*/,-]+$/.test(expr.trim());

export type TemplateFields = { directory: string; agent: string; permissionMode: PermissionMode | null; prompt: string; existingSessionId: string | null };

/** Reads the plain template envelope. Encrypted templates (from the old e2ee app) can't be read here. */
export function readTemplate(templateCiphertext: string): TemplateFields | null {
    try {
        const env = JSON.parse(templateCiphertext) as { kind?: string; payload?: Record<string, unknown>; existingSessionId?: string };
        if (env.kind !== "halohive_automation_template_plain_v1" || !env.payload || typeof env.payload !== "object") return null;
        const p = env.payload;
        const s = (v: unknown) => (typeof v === "string" ? v : "");
        const target = p.backendTarget as { agentId?: unknown } | undefined;
        return {
            directory: s(p.directory),
            agent: s(p.agent) || s(target?.agentId),
            permissionMode: (s(p.permissionMode) as PermissionMode) || null,
            prompt: s(p.prompt),
            existingSessionId: s(env.existingSessionId) || s(p.existingSessionId) || null,
        };
    } catch {
        return null;
    }
}

/** The template the daemon turns into a session (see the CLI's automationTemplateExecution TemplateSchema). */
export function buildTemplate(d: Pick<AutomationDraft, "directory" | "agent" | "permissionMode" | "prompt">, now: number): string {
    const prompt = d.prompt.trim();
    return JSON.stringify({
        kind: "halohive_automation_template_plain_v1",
        payload: {
            directory: d.directory.trim(),
            backendTarget: { kind: "builtInAgent", agentId: d.agent },
            permissionMode: d.permissionMode,
            permissionModeUpdatedAt: now,
            transcriptStorage: "persisted",
            sessionEncryptionMode: "plain",
            ...(prompt ? { prompt, displayText: prompt } : {}),
        },
    });
}

export function automationBody(d: AutomationDraft, timezone: string, now: number): Record<string, unknown> {
    return {
        name: d.name.trim(),
        enabled: d.enabled,
        schedule: scheduleBody(d.schedule, timezone),
        targetType: "new_session",
        templateCiphertext: buildTemplate(d, now),
        assignments: [{ machineId: d.machineId, enabled: true, priority: 0 }],
    };
}

export type DraftProblem = "name" | "machine" | "folder" | "agent" | "prompt" | "interval" | "cron";

export function draftProblems(d: AutomationDraft): DraftProblem[] {
    const out: DraftProblem[] = [];
    if (!d.name.trim()) out.push("name");
    if (!d.machineId) out.push("machine");
    if (!d.directory.trim().startsWith("/")) out.push("folder");
    if (!d.agent) out.push("agent");
    if (!d.prompt.trim()) out.push("prompt");
    if (d.schedule.kind === "interval" && !(Number.isInteger(d.schedule.every) && d.schedule.every >= 1 && d.schedule.every * UNIT_MS[d.schedule.unit] >= 60_000)) out.push("interval");
    if (d.schedule.kind === "cron" && !looksLikeCron(d.schedule.expr)) out.push("cron");
    return out;
}

/** Paused automations last, then by next run (soonest first), then by name. */
export function sortAutomations(list: readonly Automation[]): Automation[] {
    return [...list].sort(
        (a, b) => Number(b.enabled) - Number(a.enabled) || (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || a.name.localeCompare(b.name),
    );
}

export const isRunLive = (r: Pick<AutomationRun, "state">) => r.state === "queued" || r.state === "claimed" || r.state === "running";
