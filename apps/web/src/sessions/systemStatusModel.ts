/** Daemon health checks for the System status page, read from hh's bug-report diagnostics RPCs. */

export const STATUS_RPC = { diagnostics: "bugreport.collectDiagnostics", logTail: "bugreport.getLogTail" } as const;

export type Severity = "info" | "warning" | "error";
export type Warning = { code: string; severity: Severity; message: string; commands: string[] };
export type MachineCheck = {
    capturedAt: string | null;
    daemonRunning: boolean | null;
    serviceInstalled: boolean | null;
    cliVersion: string | null;
    serverUrl: string | null;
    /** null when the daemon didn't say which server or account it uses */
    sameServer: boolean | null;
    sameAccount: boolean | null;
    warnings: Warning[];
};

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

/** Scheme + host + port, lowercased, so `https://X.me/` and `https://x.me` compare equal. */
export function originOf(url: string | null): string | null {
    if (!url) return null;
    try {
        return new URL(url).origin.toLowerCase();
    } catch {
        return null;
    }
}

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/** What the daemon reports about itself, compared with the server and account this page uses. */
export function machineCheck(raw: unknown, here: { origin: string; accountId: string | null }): MachineCheck {
    const snap = rec(rec(raw).doctorSnapshot);
    const status = rec(snap.daemonStatus);
    const daemon = rec(status.daemon);
    const service = rec(status.service);
    const server = rec(Object.keys(rec(status.server)).length ? status.server : snap.server);
    const urls = [str(server.publicServerUrl), str(server.serverUrl)].filter((u): u is string => !!u);
    const origins = urls.map(originOf).filter((o): o is string => !!o);
    const accountId = str(snap.accountId);
    const warnings = (Array.isArray(snap.warnings) ? snap.warnings : [])
        .map((w): Warning | null => {
            const r = rec(w);
            const message = str(r.message);
            if (!message) return null;
            const severity = r.severity === "error" || r.severity === "info" ? r.severity : "warning";
            const commands = (Array.isArray(r.repairCommands) ? r.repairCommands : []).map(str).filter((c): c is string => !!c);
            return { code: str(r.code) ?? "", severity, message, commands };
        })
        .filter((w): w is Warning => !!w)
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    return {
        capturedAt: str(snap.capturedAt),
        daemonRunning: bool(daemon.running),
        serviceInstalled: bool(service.installed),
        cliVersion: str(daemon.startedWithCliVersion),
        serverUrl: urls[0] ?? null,
        sameServer: origins.length ? origins.includes(here.origin.toLowerCase()) : null,
        sameAccount: accountId && here.accountId ? accountId === here.accountId : null,
        warnings,
    };
}

export type LogTail = { kind: "ok"; path: string; text: string } | { kind: "error"; message: string };

export function logTail(raw: unknown): LogTail {
    const r = rec(raw);
    if (r.ok === true && typeof r.tail === "string") return { kind: "ok", path: str(r.path) ?? "", text: r.tail };
    return { kind: "error", message: str(r.error) ?? "" };
}
