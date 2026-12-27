/** Machine details, renames and live `update-machine` bodies. */

import type { MachineRow } from "@/api/machines";
import type { SessionRow } from "@/api/sessions";
import { decodeMachineBlob } from "./newSessionModel";
import { activityAt } from "./sessionModel";

type Rec = Record<string, unknown>;
const isObject = (v: unknown): v is Rec => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Plain-mode blob as the server stores it: base64 of `{t:"plain", v}`. */
export function encodeMachineBlob(v: Rec): string {
    const bytes = new TextEncoder().encode(JSON.stringify({ t: "plain", v }));
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
}

export type MachineDetail = {
    id: string;
    name: string;
    host: string | null;
    platform: string | null;
    homeDir: string | null;
    cliVersion: string | null;
    online: boolean;
    /** The daemon lets the web app open a shell here (config.toml [terminal] enabled; off by default). */
    terminalEnabled: boolean;
    activeAt: number;
    daemon: { pid: number | null; httpPort: number | null; startedAt: number | null; cliVersion: string | null; status: string | null };
};

export function machineDetail(row: MachineRow): MachineDetail {
    const meta = decodeMachineBlob(row.metadata);
    const d = decodeMachineBlob(row.daemonState);
    const host = str(meta.host);
    return {
        id: row.id,
        name: str(meta.displayName) ?? host ?? row.id.slice(0, 8),
        host,
        platform: str(meta.platform),
        homeDir: str(meta.homeDir),
        cliVersion: str(meta.happyCliVersion),
        online: row.active,
        terminalEnabled: meta.daemonTerminalEnabled === true,
        activeAt: row.activeAt,
        daemon: {
            pid: num(d.pid),
            httpPort: num(d.httpPort),
            startedAt: num(d.startTime) ?? num(d.startedAt),
            cliVersion: str(d.startedWithCliVersion),
            status: str(d.status),
        },
    };
}

/** Metadata with a new display name; an empty name goes back to the host name. */
export function withDisplayName(meta: Rec, name: string): Rec {
    const { displayName: _old, ...rest } = meta;
    const trimmed = name.trim();
    return trimmed ? { ...rest, displayName: trimmed } : rest;
}

/** Sessions started on this machine, newest activity first. Archived ones are left out. */
export function machineSessions(sessions: readonly SessionRow[], machineId: string): SessionRow[] {
    return sessions
        .filter((s) => s.archivedAt == null && sessionMachineId(s) === machineId)
        .sort((a, b) => activityAt(b) - activityAt(a));
}

function sessionMachineId(s: SessionRow): string | null {
    if (!s.metadata) return null;
    try {
        const m = JSON.parse(s.metadata) as unknown;
        return isObject(m) && typeof m.machineId === "string" ? m.machineId : null;
    } catch {
        return null;
    }
}

/** Applies a socket `update-machine` body. Fields the update leaves out stay as they were. */
export function applyMachineUpdate(machines: MachineRow[] | null, body: Rec): MachineRow[] | null {
    if (!machines || typeof body.machineId !== "string") return machines;
    const i = machines.findIndex((m) => m.id === body.machineId);
    const cur = machines[i];
    if (!cur) return machines;
    const next: MachineRow = { ...cur };
    const meta = body.metadata as { value: string | null; version: number } | undefined;
    if (isObject(meta) && typeof meta.version === "number" && meta.version > cur.metadataVersion) {
        next.metadata = meta.value;
        next.metadataVersion = meta.version;
    }
    const daemon = body.daemonState as { value: string | null; version: number } | undefined;
    if (isObject(daemon) && typeof daemon.version === "number" && daemon.version > (cur.daemonStateVersion ?? -1)) {
        next.daemonState = daemon.value;
        next.daemonStateVersion = daemon.version;
    }
    if (typeof body.active === "boolean") next.active = body.active;
    if (typeof body.activeAt === "number") next.activeAt = body.activeAt;
    if (body.revokedAt !== undefined) next.revokedAt = (body.revokedAt as number | null) ?? null;
    if (body.replacedByMachineId !== undefined) next.replacedByMachineId = (body.replacedByMachineId as string | null) ?? null;
    const out = machines.slice();
    out[i] = next;
    return out;
}

/** The two commands that link a computer: install `hh` from this server, then point it here and sign in. */
export function machineSetupCommands(origin: string): { install: string; setup: string } {
    const base = origin.trim().replace(/\/+$/, "");
    return { install: `curl -fsSL ${base}/install.sh | sh`, setup: `hh setup --relay "${base}"` };
}

/** Whether a session's machine allows the web terminal. Unknown machines and old daemons say no. */
export function machineTerminalEnabled(rows: readonly MachineRow[] | null, machineId: string | null | undefined): boolean {
    const row = machineId ? rows?.find((r) => r.id === machineId) : undefined;
    return row ? machineDetail(row).terminalEnabled : false;
}
