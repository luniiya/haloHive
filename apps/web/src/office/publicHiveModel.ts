import { toOfficeSessions, type OfficeSession } from "./agentsModel";
import { parseLayout } from "./editorModel";
import { defaultLayout, type Layout } from "./officeModel";

export type PublicHivePayload = {
    layout: unknown;
    styleId: string | null;
    sessions: readonly { id: string; harness: string | null; project: string | null; status: "needs-you" | "working" | "online" }[];
    /** Who is in the owner's office, as their app last saved it. */
    agents?: unknown;
};

export function publicHiveUrl(origin: string, token: string): string {
    return `${origin.replace(/\/+$/, "")}/hive/${encodeURIComponent(token)}`;
}

export function publicHiveLayout(value: unknown): Layout {
    return parseLayout(value) ?? defaultLayout();
}

export function publicHiveSessions(rows: PublicHivePayload["sessions"]): OfficeSession[] {
    return toOfficeSessions(rows.map((row) => ({ ...row, title: "", archived: false })));
}
