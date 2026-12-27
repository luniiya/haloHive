import { useMemo, useState } from "react";
import { Link } from "react-router";

import { RpcCallError } from "@/api/socket";
import { locale, t } from "@/i18n";
import { machineList, type MachineInfo } from "@/sessions/newSessionModel";
import { relativeTime } from "@/sessions/sessionModel";
import { logTail, machineCheck, STATUS_RPC, type LogTail, type MachineCheck } from "@/sessions/systemStatusModel";
import { machineCall, useStore } from "@/store/store";
import { CopyButton } from "./CopyButton";
import { IconBack } from "./icons";
import { InfoSection, useMachines } from "./MachinesScreen";

export const systemStatusSearchTexts = () => [t("systemStatus"), t("systemStatusLinkHint")];

/** Is this page connected, who is signed in, and is each machine's daemon healthy and pointed here. */
export function SystemStatusScreen() {
    const connected = useStore((s) => s.connected);
    const auth = useStore((s) => s.auth);
    const account = auth.status === "signed-in" ? auth.account : null;
    const { rows, failed } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const now = Date.now();
    const online = machines.filter((m) => m.online).length;

    const here: [string, string, boolean?][] = [
        [t("statusServer"), window.location.origin, true],
        [t("statusConnection"), connected ? t("statusLive") : t("statusReconnecting")],
        [t("statusSignedInAs"), account ? account.username : "—"],
        [t("statusAccountId"), account?.id ?? "—", true],
        [t("machines"), `${online}/${machines.length} ${t("statusOnline").toLowerCase()}`],
    ];

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings machine">
                    <h1>{t("systemStatus")}</h1>
                    <p className="dialog-hint">{t("systemStatusHint")}</p>
                    <InfoSection title={t("statusThisApp")} rows={here} />
                    {failed && <p className="error">{t("errGeneric")}</p>}
                    {machines.map((m) => (
                        <MachineHealth key={m.id} machine={m} accountId={account?.id ?? null} now={now} />
                    ))}
                </div>
            </div>
        </>
    );
}

type Check = { kind: "idle" } | { kind: "loading" } | { kind: "ready"; check: MachineCheck; raw: unknown } | { kind: "unsupported" } | { kind: "error" };

function MachineHealth({ machine: m, accountId, now }: { machine: MachineInfo; accountId: string | null; now: number }) {
    const [check, setCheck] = useState<Check>({ kind: "idle" });
    const [log, setLog] = useState<LogTail | "loading" | null>(null);

    const run = async () => {
        setCheck({ kind: "loading" });
        try {
            const raw = await machineCall(m.id, STATUS_RPC.diagnostics, {}, 30_000);
            setCheck({ kind: "ready", raw, check: machineCheck(raw, { origin: window.location.origin, accountId }) });
        } catch (e) {
            setCheck(e instanceof RpcCallError && e.code === "RPC_METHOD_NOT_AVAILABLE" ? { kind: "unsupported" } : { kind: "error" });
        }
    };
    const showLog = async () => {
        setLog("loading");
        try {
            setLog(logTail(await machineCall(m.id, STATUS_RPC.logTail, { maxBytes: 20_000 })));
        } catch {
            setLog({ kind: "error", message: "" });
        }
    };

    const yesNo = (v: boolean | null, yes: string, no: string) => (v === null ? "—" : v ? yes : no);
    const c = check.kind === "ready" ? check.check : null;
    const rows: [string, string, boolean?][] = c
        ? [
              [t("daemonStatus"), yesNo(c.daemonRunning, t("statusRunning"), t("statusStopped"))],
              [t("statusBackgroundService"), yesNo(c.serviceInstalled, t("statusInstalled"), t("statusNotInstalled"))],
              [t("startedWithCli"), c.cliVersion ?? "—", true],
              [t("statusDaemonServer"), `${c.serverUrl ?? "—"}${c.sameServer === false ? ` · ${t("statusOtherServer")}` : ""}`, true],
              [t("statusDaemonAccount"), yesNo(c.sameAccount, t("statusSameAccount"), t("statusOtherAccount"))],
          ]
        : [];

    return (
        <section className="machine-section status-machine" data-testid={`status-machine-${m.id}`}>
            <div className="page-title">
                <h2>
                    <span className="dot" data-status={m.online ? "online" : "offline"} /> {m.host}
                </h2>
                <div className="status-actions">
                    {check.kind === "ready" && <CopyButton text={JSON.stringify(check.raw, null, 2)} label={t("statusCopyReport")} small />}
                    <button className="btn btn-small" disabled={!m.online || check.kind === "loading"} onClick={() => void run()} data-testid={`status-check-${m.id}`}>
                        {check.kind === "loading" ? t("statusChecking") : t("statusCheck")}
                    </button>
                </div>
            </div>
            {!m.online && <p className="dialog-hint">{t("machineOfflineSince").replace("{when}", relativeTime(m.activeAt, now, locale))}</p>}
            {check.kind === "unsupported" && <p className="dialog-hint">{t("statusTooOld")}</p>}
            {check.kind === "error" && <p className="error">{t("errGeneric")}</p>}
            {c && (
                <>
                    <dl className="info-list">
                        {rows.map(([k, v, mono]) => (
                            <div key={k} className="info-row">
                                <dt>{k}</dt>
                                <dd className={mono ? "mono" : undefined}>{v}</dd>
                            </div>
                        ))}
                    </dl>
                    {c.warnings.length === 0 ? (
                        <p className="dialog-hint" data-testid="status-no-warnings">
                            {t("statusNoProblems")}
                        </p>
                    ) : (
                        <ul className="status-warnings">
                            {c.warnings.map((w) => (
                                <li key={w.code + w.message} data-severity={w.severity}>
                                    <span>{w.message}</span>
                                    {w.commands.map((cmd) => (
                                        <div key={cmd} className="setup-command">
                                            <code className="mono">{cmd}</code>
                                            <CopyButton text={cmd} label={t("copy")} small />
                                        </div>
                                    ))}
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="form-actions">
                        <button className="btn btn-small" onClick={() => (log ? setLog(null) : void showLog())} data-testid={`status-log-${m.id}`}>
                            {log ? t("statusHideLog") : t("statusShowLog")}
                        </button>
                    </div>
                    {log === "loading" && <p className="dialog-hint">{t("loading")}</p>}
                    {log && log !== "loading" && (log.kind === "ok" ? <pre className="input mono-input prof-env status-log">{log.text || "—"}</pre> : <p className="error">{log.message || t("errGeneric")}</p>)}
                </>
            )}
        </section>
    );
}
