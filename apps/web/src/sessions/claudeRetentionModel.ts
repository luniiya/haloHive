import type { AccountSettings } from "@/api/settings";
import type { MachineRow } from "@/api/machines";
import { decodeMachineBlob } from "./newSessionModel";

/**
 * How long Claude Code keeps local session history (its `cleanupPeriodDays`), set once for the
 * account in `claudeSessionRetentionV1`. Each daemon writes it into Claude's user settings and
 * reports back in `daemonState.providerSettingsV1.claude`.
 */
export type RetentionPolicy = { mode: "providerDefault" } | { mode: "days"; days: number } | null;
export type RetentionChoice = "unmanaged" | "providerDefault" | "year" | "century" | "custom";
export const RETENTION_CHOICES: readonly RetentionChoice[] = ["unmanaged", "providerDefault", "year", "century", "custom"];
export const YEAR_DAYS = 365;
export const CENTURY_DAYS = 36_500;
const KEY = "claudeSessionRetentionV1";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const validDays = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

export function readPolicy(v: unknown): RetentionPolicy {
    const r = rec(v);
    if (!r) return null;
    if (r.mode === "providerDefault" && Object.keys(r).length === 1) return { mode: "providerDefault" };
    if (r.mode === "days" && validDays(r.days) && Object.keys(r).length === 2) return { mode: "days", days: r.days };
    return null;
}

export const retentionPolicy = (s: AccountSettings): RetentionPolicy => readPolicy(s[KEY]);

export function samePolicy(a: RetentionPolicy, b: RetentionPolicy): boolean {
    if (a === null || b === null) return a === b;
    return a.mode === b.mode && (a.mode !== "days" || (b.mode === "days" && a.days === b.days));
}

export function choiceOf(p: RetentionPolicy): RetentionChoice {
    if (p === null) return "unmanaged";
    if (p.mode === "providerDefault") return "providerDefault";
    return p.days === YEAR_DAYS ? "year" : p.days === CENTURY_DAYS ? "century" : "custom";
}

/** The policy a choice stands for; `custom` needs a whole number of days, else null is returned as "not valid". */
export function policyOf(choice: RetentionChoice, customDays?: string): RetentionPolicy | "invalid" {
    switch (choice) {
        case "unmanaged":
            return null;
        case "providerDefault":
            return { mode: "providerDefault" };
        case "year":
            return { mode: "days", days: YEAR_DAYS };
        case "century":
            return { mode: "days", days: CENTURY_DAYS };
        case "custom": {
            const text = (customDays ?? "").trim();
            const n = Number(text);
            return /^\d+$/.test(text) && validDays(n) ? { mode: "days", days: n } : "invalid";
        }
    }
}

export function withRetention(s: AccountSettings, p: RetentionPolicy): AccountSettings {
    const { [KEY]: _old, ...rest } = s;
    return p === null ? rest : { ...rest, [KEY]: p };
}

export type TargetStatus = "applied" | "unmanaged" | "error" | "managed";
export type RetentionReport = { policy: RetentionPolicy; targets: { id: string; status: TargetStatus; currentDays: number | null; reason?: string }[] };
export type MachineRetentionStatus = "applied" | "unmanagedStatus" | "pending" | "unknown" | "error" | "managed";
const TARGET_STATUSES: readonly string[] = ["applied", "unmanaged", "error", "managed"];

function readReport(v: unknown): RetentionReport | null {
    const r = rec(v);
    if (!r || !Array.isArray(r.targets)) return null;
    if (r.policy !== null && readPolicy(r.policy) === null) return null;
    const targets: RetentionReport["targets"] = [];
    for (const raw of r.targets) {
        const t = rec(raw);
        if (!t || typeof t.id !== "string" || !t.id || !TARGET_STATUSES.includes(t.status as string)) return null;
        const days = t.currentDays;
        if (days !== null && !(typeof days === "number" && Number.isInteger(days) && days >= 0)) return null;
        targets.push({ id: t.id, status: t.status as TargetStatus, currentDays: days, ...(typeof t.reason === "string" ? { reason: t.reason } : {}) });
    }
    return { policy: readPolicy(r.policy), targets };
}

/**
 * The daemon's report, trusted only when it comes from the daemon running now: the report's source
 * must name the same pid, start time and CLI version as the machine's current daemon state.
 */
export function machineReport(row: MachineRow): { report: RetentionReport | null; current: boolean; rawError: boolean } {
    const state = decodeMachineBlob(row.daemonState);
    const meta = decodeMachineBlob(row.metadata);
    const source = rec(state.providerSettingsSourceV1);
    const cliVersion = meta.happyCliVersion;
    const current =
        !!source &&
        typeof state.pid === "number" &&
        typeof state.startedAt === "number" &&
        typeof cliVersion === "string" &&
        !!cliVersion &&
        source.pid === state.pid &&
        source.startedAt === state.startedAt &&
        source.cliVersion === cliVersion;
    const raw = rec(state.providerSettingsV1)?.claude;
    return { report: current ? readReport(raw) : null, current, rawError: current && rec(raw)?.status === "error" };
}

export function machineRetentionStatus(row: MachineRow, selected: RetentionPolicy): MachineRetentionStatus {
    const { report, rawError } = machineReport(row);
    if (!report) return rawError ? "error" : "unknown";
    if (!samePolicy(report.policy, selected)) return "pending";
    if (report.targets.some((t) => t.status === "error")) return "error";
    if (report.targets.some((t) => t.status === "managed")) return "managed";
    if (report.targets.length === 0) return "unknown";
    return selected === null ? "unmanagedStatus" : "applied";
}

/** A change that may let Claude delete history sooner than now asks first. */
export function needsConfirmation(next: RetentionPolicy, current: RetentionPolicy, rows: readonly MachineRow[]): boolean {
    if (next === null || samePolicy(next, current)) return false;
    if (next.mode === "providerDefault" || rows.length === 0) return true;
    return rows.some((row) => {
        const { report } = machineReport(row);
        return !report || report.targets.length === 0 || report.targets.some((t) => t.status === "error" || t.status === "managed" || t.currentDays === null || t.currentDays > next.days);
    });
}
