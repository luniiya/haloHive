import type { AccountSettings } from "@/api/settings";

/**
 * MCP servers (`mcpServersSettingsV1`, schema in `packages/protocol/src/mcpServers/settingsV1.ts`).
 * The CLI turns them into each session's MCP config: a server is on only where a binding switches
 * it on (all machines, one machine, or one folder on a machine; the most specific wins).
 */

type Obj = Record<string, unknown>;
const objOf = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

export type ValueRef = { t: "literal"; v: string } | { t: "savedSecret"; secretId: string };
export type Transport = "stdio" | "http" | "sse";
export const TRANSPORTS: readonly Transport[] = ["stdio", "http", "sse"];

export type McpServer = {
    id: string;
    name: string;
    title?: string;
    description?: string;
    transport: Transport;
    stdio?: { command: string; args: string[] };
    remote?: { url: string; headers: Record<string, ValueRef> };
    env: Record<string, ValueRef>;
    createdAt: number;
    updatedAt: number;
};

export type BindingTarget = { t: "allMachines" } | { t: "machine"; machineId: string } | { t: "workspace"; machineId: string; workspaceRoot: string };
export type McpBinding = { id: string; serverId: string; enabled: boolean; target: BindingTarget; overrides?: Obj; createdAt: number; updatedAt: number };
export type McpSettings = { v: 1; strictMode: boolean; servers: McpServer[]; bindings: McpBinding[] };

const KEY = "mcpServersSettingsV1";

export function mcpSettings(s: AccountSettings): McpSettings {
    const raw = objOf(s[KEY]);
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof objOf(x).id === "string") : []);
    return { v: 1, strictMode: raw.strictMode === true, servers: list(raw.servers) as McpServer[], bindings: list(raw.bindings) as McpBinding[] };
}
const withMcp = (s: AccountSettings, m: McpSettings): AccountSettings => ({ ...s, [KEY]: m });

export const withStrictMode = (s: AccountSettings, on: boolean) => withMcp(s, { ...mcpSettings(s), strictMode: on });

// --- server editing ---

const NAME_RE = /^[a-z0-9_-]+$/;
const RESERVED = new Set(["halohive", "__proto__", "prototype", "constructor"]);
const ENV_RE = /^[A-Z_][A-Z0-9_]*$/;
const HEADER_RE = /^[A-Za-z0-9-]+$/;

/** What the server form edits. Arguments, headers and env are one entry per line. */
export type ServerDraft = { name: string; title: string; description: string; transport: Transport; command: string; args: string; url: string; headers: string; env: string };

export type DraftProblem = "nameInvalid" | "nameReserved" | "nameTaken" | "commandMissing" | "urlMissing" | "headerInvalid" | "envInvalid";

const literalLines = (rec: Record<string, ValueRef> | undefined, sep: string) =>
    Object.entries(rec ?? {})
        .flatMap(([k, v]) => (v?.t === "literal" ? [`${k}${sep}${v.v}`] : []))
        .join("\n");

/** Names whose value is a saved secret; the form can't show them, so saving keeps them. */
export const secretKeys = (rec: Record<string, ValueRef> | undefined) => Object.keys(rec ?? {}).filter((k) => rec![k]?.t === "savedSecret");

export function draftOfServer(server: McpServer | null): ServerDraft {
    return {
        name: server?.name ?? "",
        title: server?.title ?? "",
        description: server?.description ?? "",
        transport: server?.transport ?? "stdio",
        command: server?.stdio?.command ?? "",
        args: (server?.stdio?.args ?? []).join("\n"),
        url: server?.remote?.url ?? "",
        headers: literalLines(server?.remote?.headers, ": "),
        env: literalLines(server?.env, "="),
    };
}

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** Parses `KEY<sep>value` lines; null when a line has no separator or a bad key. */
function parsePairs(text: string, sep: string, keyRe: RegExp): Record<string, ValueRef> | null {
    const out: Record<string, ValueRef> = {};
    for (const line of lines(text)) {
        const at = line.indexOf(sep);
        if (at <= 0) return null;
        const key = line.slice(0, at).trim();
        if (!keyRe.test(key)) return null;
        out[key] = { t: "literal", v: line.slice(at + sep.length).trim() };
    }
    return out;
}

export function draftProblem(d: ServerDraft, servers: readonly McpServer[], selfId: string | null): DraftProblem | null {
    const name = d.name.trim();
    if (!NAME_RE.test(name)) return "nameInvalid";
    if (RESERVED.has(name)) return "nameReserved";
    if (servers.some((x) => x.name === name && x.id !== selfId)) return "nameTaken";
    if (d.transport === "stdio" && !d.command.trim()) return "commandMissing";
    if (d.transport !== "stdio" && !d.url.trim()) return "urlMissing";
    if (d.transport !== "stdio" && !parsePairs(d.headers, ":", HEADER_RE)) return "headerInvalid";
    if (!parsePairs(d.env, "=", ENV_RE)) return "envInvalid";
    return null;
}

/** Saved secrets from before stay unless the form now gives that name a value. */
const keepSecrets = (prev: Record<string, ValueRef> | undefined, next: Record<string, ValueRef>) => {
    const out = { ...next };
    for (const k of secretKeys(prev)) if (!(k in out)) out[k] = prev![k]!;
    return out;
};

/** Builds the stored server from a valid draft. */
export function serverFromDraft(id: string, d: ServerDraft, prev: McpServer | null, now: number): McpServer {
    const env = keepSecrets(prev?.env, parsePairs(d.env, "=", ENV_RE) ?? {});
    const base = {
        id,
        name: d.name.trim(),
        ...(d.title.trim() ? { title: d.title.trim() } : {}),
        ...(d.description.trim() ? { description: d.description.trim() } : {}),
        transport: d.transport,
        env,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
    };
    if (d.transport === "stdio") return { ...base, stdio: { command: d.command.trim(), args: lines(d.args) } };
    return { ...base, remote: { url: d.url.trim(), headers: keepSecrets(prev?.remote?.headers, parsePairs(d.headers, ":", HEADER_RE) ?? {}) } };
}

export function withServerSaved(s: AccountSettings, server: McpServer): AccountSettings {
    const m = mcpSettings(s);
    const at = m.servers.findIndex((x) => x.id === server.id);
    const servers = at < 0 ? [...m.servers, server] : m.servers.map((x, i) => (i === at ? server : x));
    return withMcp(s, { ...m, servers });
}

/** Removes the server and everywhere it was switched on or off. */
export function withServerDeleted(s: AccountSettings, serverId: string): AccountSettings {
    const m = mcpSettings(s);
    return withMcp(s, { ...m, servers: m.servers.filter((x) => x.id !== serverId), bindings: m.bindings.filter((b) => b.serverId !== serverId) });
}

// --- where a server is on ---

const sameTarget = (a: BindingTarget, b: BindingTarget) =>
    a.t === b.t && (a.t === "allMachines" || (a.machineId === (b as { machineId: string }).machineId && (a.t !== "workspace" || a.workspaceRoot === (b as { workspaceRoot: string }).workspaceRoot)));

/** true/false when a binding for exactly this target exists, null when none does. */
export function bindingState(s: AccountSettings, serverId: string, target: BindingTarget): boolean | null {
    const b = mcpSettings(s).bindings.find((x) => x.serverId === serverId && sameTarget(objOf(x.target) as BindingTarget, target));
    return b ? b.enabled === true : null;
}

/** Sets on/off for one target; null removes the binding so the broader one applies. Overrides are kept. */
export function withBinding(s: AccountSettings, serverId: string, target: BindingTarget, enabled: boolean | null, now: number, newId: () => string): AccountSettings {
    const m = mcpSettings(s);
    const at = m.bindings.findIndex((x) => x.serverId === serverId && sameTarget(objOf(x.target) as BindingTarget, target));
    let bindings = m.bindings;
    if (enabled === null) bindings = bindings.filter((_, i) => i !== at);
    else if (at >= 0) bindings = bindings.map((b, i) => (i === at ? { ...b, enabled, updatedAt: now } : b));
    else bindings = [...bindings, { id: newId(), serverId, enabled, target, createdAt: now, updatedAt: now }];
    return withMcp(s, { ...m, bindings });
}

/** Folder bindings for one server, in the order they were added. */
export const folderBindings = (s: AccountSettings, serverId: string) =>
    mcpSettings(s).bindings.filter((b): b is McpBinding & { target: Extract<BindingTarget, { t: "workspace" }> } => b.serverId === serverId && objOf(b.target).t === "workspace");

export const isAbsolutePath = (p: string) => p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p) || p.startsWith("\\\\");

/** Where a server is on, for its row: everywhere, in some places, or nowhere. */
export function serverReach(s: AccountSettings, serverId: string): { kind: "everywhere" } | { kind: "some"; count: number } | { kind: "off" } {
    const on = mcpSettings(s).bindings.filter((b) => b.serverId === serverId && b.enabled === true);
    if (on.some((b) => objOf(b.target).t === "allMachines")) return { kind: "everywhere" };
    return on.length ? { kind: "some", count: on.length } : { kind: "off" };
}

/** Replaces one server's bindings (the dialog edits them on a copy and saves them with the server). */
export function withServerBindings(s: AccountSettings, serverId: string, from: AccountSettings): AccountSettings {
    const m = mcpSettings(s);
    const mine = mcpSettings(from).bindings.filter((b) => b.serverId === serverId);
    return withMcp(s, { ...m, bindings: [...m.bindings.filter((b) => b.serverId !== serverId), ...mine] });
}

export const newMcpId = (kind: "srv" | "bind") => `${kind}_${crypto.randomUUID()}`;
