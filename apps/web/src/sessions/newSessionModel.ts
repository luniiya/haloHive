/** Starting a session on a machine: machine metadata, folder suggestions, agents, the spawn request. */

import type { TerminalSpawnOptions } from "./settingsModel";
import type { MachineRow } from "@/api/machines";
import type { SessionRow } from "@/api/sessions";
import { isChatPath } from "./chatModel";
import { choices, type PermissionMode } from "./controlsModel";

type Rec = Record<string, unknown>;
const isObject = (v: unknown): v is Rec => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export type MachineInfo = { id: string; host: string; platform: string | null; homeDir: string | null; cliVersion: string | null; online: boolean; activeAt: number };

/** Decodes machine metadata: base64 of `{t:"plain", v}` (older rows may hold the JSON itself). */
export function decodeMachineBlob(raw: string | null | undefined): Rec {
    if (!raw) return {};
    const tryJson = (s: string): unknown => {
        try {
            return JSON.parse(s);
        } catch {
            return null;
        }
    };
    let parsed = tryJson(raw);
    if (parsed === null) {
        try {
            parsed = tryJson(new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))));
        } catch {
            parsed = null;
        }
    }
    if (!isObject(parsed)) return {};
    return parsed.t === "plain" && isObject(parsed.v) ? parsed.v : parsed;
}

/** Usable machines, online first, then most recently seen. Revoked and replaced ones are left out. */
export function machineList(rows: readonly MachineRow[]): MachineInfo[] {
    return rows
        .filter((m) => m.revokedAt == null && !m.replacedByMachineId)
        .map((m) => {
            const meta = decodeMachineBlob(m.metadata);
            return {
                id: m.id,
                host: str(meta.displayName) ?? str(meta.host) ?? m.id.slice(0, 8),
                platform: str(meta.platform),
                homeDir: str(meta.homeDir),
                cliVersion: str(meta.happyCliVersion),
                online: m.active,
                activeAt: m.activeAt,
            };
        })
        .sort((a, b) => Number(b.online) - Number(a.online) || b.activeAt - a.activeAt);
}

const parseJson = (raw: string | null): Rec => {
    if (!raw) return {};
    try {
        const v = JSON.parse(raw) as unknown;
        return isObject(v) ? v : {};
    } catch {
        return {};
    }
};

/** Folders recently used on this machine, newest first, at most `limit`. Chat folders are left out. */
export function recentFolders(sessions: readonly SessionRow[], machineId: string, limit = 8): string[] {
    const seen = new Map<string, number>();
    for (const s of sessions) {
        const meta = parseJson(s.metadata);
        const path = str(meta.path);
        if (!path || meta.machineId !== machineId || isChatPath(path)) continue;
        const at = Math.max(s.activeAt || 0, s.updatedAt || 0);
        if ((seen.get(path) ?? -1) < at) seen.set(path, at);
    }
    return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([p]) => p);
}

/** `~` and `~/x` become absolute; the daemon wants a real path. */
export function expandHome(path: string, home: string | null): string {
    const p = path.trim();
    if (!home) return p;
    if (p === "~") return home;
    if (p.startsWith("~/")) return `${home.replace(/\/+$/, "")}/${p.slice(2)}`;
    return p;
}

/** The reverse, for display. */
export function shortenHome(path: string, home: string | null): string {
    if (!home) return path;
    if (path === home) return "~";
    return path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

/** Agent CLIs the daemon found (`capabilities.detect`, checklist `new-session`): `cli.<agent>` results with `available: true`. */
export function detectedAgents(response: unknown): string[] {
    const results = isObject(response) && isObject(response.results) ? response.results : {};
    const out: string[] = [];
    for (const [id, r] of Object.entries(results)) {
        if (!id.startsWith("cli.") || !isObject(r) || r.ok !== true) continue;
        if (isObject(r.data) && r.data.available === true) out.push(id.slice(4));
    }
    // Claude first, the rest in the daemon's order
    return out.sort((a, b) => Number(b === "claude") - Number(a === "claude"));
}

export type SpawnRequest = {
    modelId?: string | null;
    directory: string;
    agentId: string;
    permissionMode: PermissionMode;
    approveNewDirectory: boolean;
    nonce: string;
    firstInput: { text: string; localId: string; meta: Rec } | null;
    now: number;
    /** tmux / zellij / herdr; left out to start without a terminal host */
    terminal?: TerminalSpawnOptions | null;
    /** A profile picked for the session, with the variables it starts with (see profilesModel). */
    profile?: { id: string; env: Record<string, string> } | null;
};

/** The daemon's `spawn-happy-session` params (current shape, CLI >= 0.2.10). */
export function spawnParams(r: SpawnRequest): Rec {
    return {
        type: "spawn-in-directory",
        directory: r.directory,
        transcriptStorage: "persisted",
        approvedNewDirectoryCreation: r.approveNewDirectory,
        backendTarget: { kind: "builtInAgent", agentId: r.agentId },
        spawnNonce: r.nonce,
        permissionMode: r.permissionMode,
        permissionModeUpdatedAt: r.now,
        ...(r.modelId && r.modelId !== "default" ? { modelId: r.modelId, modelUpdatedAt: r.now } : {}),
        ...(r.firstInput ? { pendingFirstInput: r.firstInput } : {}),
        ...(r.terminal ? { terminal: r.terminal } : {}),
        ...(r.profile ? { profileId: r.profile.id, environmentVariables: r.profile.env } : {}),
    };
}

export type SpawnOutcome = { kind: "started"; sessionId: string } | { kind: "confirm-folder"; directory: string } | { kind: "error"; message: string };

export function spawnOutcome(result: unknown): SpawnOutcome {
    if (!isObject(result)) return { kind: "error", message: "" };
    if (result.type === "success" && str(result.sessionId)) return { kind: "started", sessionId: str(result.sessionId)! };
    if (result.type === "requestToApproveDirectoryCreation" && str(result.directory)) return { kind: "confirm-folder", directory: str(result.directory)! };
    return { kind: "error", message: str(result.errorMessage) ?? str(result.error) ?? "" };
}

export function probeModelsRequest(agentId: string, cwd: string, profileId?: string) {
    return {
        id: `cli.${agentId}`,
        method: "probeModels",
        params: { cwd, profileId, backendTarget: { kind: "builtInAgent", agentId } },
    };
}

export function probedModels(response: unknown) {
    if (!isObject(response) || response.ok !== true || !isObject(response.result)) return null;
    const models = choices(response.result.availableModels);
    const supportsFreeform = response.result.supportsFreeform === true;
    if (!supportsFreeform && !models.some((m) => m.id !== "default")) return null;
    return { models, supportsFreeform };
}
