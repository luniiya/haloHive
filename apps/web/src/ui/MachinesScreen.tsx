import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { locale, t } from "@/i18n";
import { machineDetail, machineSessions, machineSetupCommands } from "@/sessions/machinesModel";
import { machineList, recentFolders, shortenHome } from "@/sessions/newSessionModel";
import { activityAt, parseMetadata, relativeTime, sessionStatus, sessionTitle } from "@/sessions/sessionModel";
import { detectAgents, loadMachines, removeMachine, renameMachine, stopDaemon, useStore } from "@/store/store";
import { CopyButton } from "./CopyButton";
import { Dialog } from "./Dialog";
import { IconBack } from "./icons";
import { agentName } from "./NewSessionScreen";
import { MachineRuns } from "./RunsPanel";
import { machineTerminalOverride, TERMINAL_HOSTS, terminalHost, withMachineTerminalHost, type TerminalHost } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { SelectSetting } from "./SettingControls";
import { terminalHostLabel } from "./settings/TerminalSettings";

export function useMachines() {
    const rows = useStore((s) => s.machines);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        loadMachines().catch(() => setFailed(true));
    }, []);
    return { rows, failed };
}

/** Every machine linked to the account, online first. */
export function MachinesScreen() {
    const { rows, failed } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    // ?add=1 opens the add dialog, so the phone bar's + bubble can open it too
    const [params, setParams] = useSearchParams();
    const adding = params.get("add") === "1";
    const setAdding = (on: boolean) => setParams(on ? { add: "1" } : {}, { replace: true });
    const now = Date.now();
    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column machines">
                    <div className="page-title">
                        <h1>{t("machines")}</h1>
                        <button className="btn btn-small desktop-only" onClick={() => setAdding(true)} data-testid="machine-add">
                            {t("addMachine")}
                        </button>
                    </div>
                    {failed && <p className="error">{t("errGeneric")}</p>}
                    {rows && machines.length === 0 && (
                        <div className="inbox-empty" data-testid="machines-empty">
                            <strong>{t("noMachines")}</strong>
                            <span>{t("noMachinesHint")}</span>
                        </div>
                    )}
                    <div className="machine-list">
                        {machines.map((m) => (
                            <Link key={m.id} to={`/machines/${m.id}`} className="session-item" data-testid={`machine-row-${m.id}`}>
                                <span className="dot" data-status={m.online ? "online" : "offline"} />
                                <span className="title">{m.host}</span>
                                <span className="when">{m.online ? t("statusOnline") : relativeTime(m.activeAt, now, locale)}</span>
                                <span className="meta">{[m.platform, m.cliVersion && `hh ${m.cliVersion}`].filter(Boolean).join(" · ")}</span>
                            </Link>
                        ))}
                    </div>
                </div>
            </div>
            {adding && <AddMachine onClose={() => setAdding(false)} />}
        </>
    );
}

/** How to link another computer: install hh from this server, then run its setup. */
function AddMachine({ onClose }: { onClose: () => void }) {
    const cmd = machineSetupCommands(window.location.origin);
    const steps: [string, string][] = [
        [t("addMachineInstall"), cmd.install],
        [t("addMachineSetup"), cmd.setup],
    ];
    return (
        <Dialog title={t("addMachine")} onClose={onClose} testId="add-machine">
            <p className="dialog-text">{t("addMachineIntro")}</p>
            <ol className="setup-steps">
                {steps.map(([label, command]) => (
                    <li key={command}>
                        <span className="dialog-hint">{label}</span>
                        <div className="setup-command">
                            <code className="mono">{command}</code>
                            <CopyButton text={command} label={t("copy")} small />
                        </div>
                    </li>
                ))}
            </ol>
            <p className="dialog-hint">{t("addMachineAfter")}</p>
            <div className="dialog-actions">
                <button className="btn" onClick={onClose}>
                    {t("close")}
                </button>
            </div>
        </Dialog>
    );
}

type Open = null | "rename" | "stop" | "remove";

/** One machine: what runs there, where to start a session, and its daemon. */
export function MachineScreen() {
    const { id = "" } = useParams();
    const navigate = useNavigate();
    const { rows, failed } = useMachines();
    const sessions = useStore((s) => s.sessions);
    const row = rows?.find((m) => m.id === id);
    const m = useMemo(() => (row ? machineDetail(row) : null), [row]);
    const list = useMemo(() => machineSessions(Object.values(sessions), id), [sessions, id]);
    const folders = useMemo(() => recentFolders(Object.values(sessions), id), [sessions, id]);
    const [agents, setAgents] = useState<string[] | null>(null);
    const [open, setOpen] = useState<Open>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const now = Date.now();

    useEffect(() => {
        if (!m?.online) return setAgents(null);
        let live = true;
        void detectAgents(m.id).then((found) => live && setAgents(found));
        return () => {
            live = false;
        };
    }, [m?.id, m?.online]);

    const run = async (work: () => Promise<void>, after?: () => void) => {
        setBusy(true);
        setError(null);
        try {
            await work();
            setOpen(null);
            after?.();
        } catch {
            setError(t("actionFailed"));
        } finally {
            setBusy(false);
        }
    };
    const close = () => {
        if (busy) return;
        setOpen(null);
        setError(null);
    };

    const head = (
        <header className="session-head">
            <Link to="/machines" className="icon-btn" aria-label={t("back")}>
                <IconBack />
            </Link>
        </header>
    );
    if (!m)
        return (
            <>
                {head}
                <div className="page">
                    <div className="column">{(failed || rows) && <p className="error">{failed ? t("errGeneric") : t("machineNotFound")}</p>}</div>
                </div>
            </>
        );

    const fmt = (at: number | null) => (at ? new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—");
    const info: [string, string, boolean?][] = [
        [t("infoHost"), m.host ?? "—"],
        [t("infoOs"), m.platform ?? "—"],
        [t("homeFolder"), m.homeDir ?? "—", true],
        [t("infoCliVersion"), m.cliVersion ?? "—", true],
        [t("machineId"), m.id, true],
    ];
    const daemon: [string, string, boolean?][] = [
        [t("daemonStatus"), m.online ? t("statusOnline") : t("statusOffline")],
        [t("infoProcessId"), m.daemon.pid != null ? String(m.daemon.pid) : "—", true],
        [t("httpPort"), m.daemon.httpPort != null ? String(m.daemon.httpPort) : "—", true],
        [t("startedAt"), fmt(m.daemon.startedAt)],
        [t("startedWithCli"), m.daemon.cliVersion ?? "—", true],
    ];
    const startHere = (folder?: string) => navigate(`/new?machine=${encodeURIComponent(m.id)}${folder ? `&folder=${encodeURIComponent(shortenHome(folder, m.homeDir))}` : ""}`);

    return (
        <>
            {head}
            <div className="page">
                <div className="column machine">
                    <div className="page-title">
                        <h1 data-testid="machine-name">
                            <span className="dot" data-status={m.online ? "online" : "offline"} /> {m.name}
                        </h1>
                        <button className="btn btn-small" onClick={() => setOpen("rename")} data-testid="machine-rename">
                            {t("rename")}
                        </button>
                    </div>
                    {!m.online && <p className="field-note">{t("machineOfflineSince").replace("{when}", relativeTime(m.activeAt, now, locale))}</p>}
                    {error && !open && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}

                    <section className="machine-section">
                        <div className="section-head">
                            <h2>{t("startSessionHere")}</h2>
                            <button className="btn btn-small btn-primary" disabled={!m.online} onClick={() => startHere()} data-testid="machine-new-session">
                                {t("newSession")}
                            </button>
                        </div>
                        {folders.length > 0 ? (
                            <div className="choice-row folders">
                                {folders.map((f) => (
                                    <button key={f} className="choice mono" disabled={!m.online} onClick={() => startHere(f)}>
                                        {shortenHome(f, m.homeDir)}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="field-note">{t("noRecentFolders")}</p>
                        )}
                    </section>

                    {m.online && (
                        <section className="machine-section">
                            <h2>{t("detectedAgents")}</h2>
                            {agents === null ? (
                                <p className="field-note">{t("detectingAgents")}</p>
                            ) : agents.length ? (
                                <div className="choice-row" data-testid="machine-agents">
                                    {agents.map((a) => (
                                        <span key={a} className="choice static">
                                            {agentName(a)}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="field-note">{t("noAgentsDetected")}</p>
                            )}
                        </section>
                    )}

                    <MachineTerminal machineId={m.id} />

                    {list.length > 0 && (
                        <section className="machine-section">
                            <h2>{t("sessions")}</h2>
                            {list.slice(0, 20).map((s) => {
                                const meta = parseMetadata(s.metadata);
                                return (
                                    <Link key={s.id} to={`/s/${s.id}`} className="session-item">
                                        <span className="dot" data-status={sessionStatus(s)} />
                                        <span className="title">{sessionTitle(meta) || s.id.slice(0, 8)}</span>
                                        <span className="when">{relativeTime(activityAt(s), now, locale)}</span>
                                        <span className="meta mono">{shortenHome(String(meta.path ?? ""), m.homeDir)}</span>
                                    </Link>
                                );
                            })}
                        </section>
                    )}

                    {m.online && <MachineRuns machineId={m.id} />}

                    <InfoSection title={t("details")} rows={info} />
                    <InfoSection title={t("daemon")} rows={daemon} />

                    <section className="machine-section machine-actions">
                        <button className="btn" disabled={!m.online} onClick={() => setOpen("stop")} data-testid="machine-stop-daemon">
                            {t("stopDaemon")}
                        </button>
                        <button className="btn btn-danger" onClick={() => setOpen("remove")} data-testid="machine-remove">
                            {t("removeMachine")}
                        </button>
                    </section>
                </div>
            </div>

            {open === "rename" && <RenameMachine current={m.name === m.host ? "" : m.name} placeholder={m.host ?? ""} busy={busy} error={error} onClose={close} onSave={(n) => void run(() => renameMachine(m.id, n))} />}
            {(open === "stop" || open === "remove") && (
                <Dialog title={t(open === "stop" ? "stopDaemon" : "removeMachine")} onClose={close} testId={`confirm-${open}`}>
                    <p className="dialog-text">{t(open === "stop" ? "stopDaemonConfirm" : "removeMachineConfirm")}</p>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button className="btn" onClick={close} disabled={busy}>
                            {t("cancel")}
                        </button>
                        <button
                            className="btn btn-danger"
                            data-testid="confirm"
                            disabled={busy}
                            onClick={() => void run(() => (open === "stop" ? stopDaemon(m.id) : removeMachine(m.id)), open === "remove" ? () => navigate("/machines") : undefined)}
                        >
                            {t(open === "stop" ? "stopDaemon" : "remove")}
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );
}

/** Which terminal host new sessions on this machine start in: the account's, or this machine's own. */
function MachineTerminal({ machineId }: { machineId: string }) {
    const { settings, save } = useAccountSettings();
    const own = machineTerminalOverride(settings ?? {}, machineId);
    const accountHost = terminalHost(settings ?? {}, null);
    type Choice = TerminalHost | "account";
    const options: { value: Choice; label: string }[] = [
        { value: "account", label: t("terminalFollowAccount").replace("{host}", terminalHostLabel(accountHost)) },
        ...TERMINAL_HOSTS.map((h) => ({ value: h, label: terminalHostLabel(h) })),
    ];
    return (
        <section className="machine-section">
            <SelectSetting<Choice>
                label={t("terminalHost")}
                hint={t("terminalMachineHint")}
                value={own ?? "account"}
                options={options}
                disabled={!settings}
                onChange={(v) => void save((s) => withMachineTerminalHost(s, machineId, v === "account" ? null : v))}
                testId="machine-terminal-host"
            />
        </section>
    );
}

export function InfoSection({ title, rows }: { title: string; rows: [string, string, boolean?][] }) {
    return (
        <section className="machine-section">
            <h2>{title}</h2>
            <dl className="info-list">
                {rows.map(([k, v, mono]) => (
                    <div key={k} className="info-row">
                        <dt>{k}</dt>
                        <dd className={mono ? "mono" : undefined}>{v}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function RenameMachine({ current, placeholder, busy, error, onClose, onSave }: { current: string; placeholder: string; busy: boolean; error: string | null; onClose: () => void; onSave: (name: string) => void }) {
    const [name, setName] = useState(current);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        onSave(name);
    };
    return (
        <Dialog title={t("renameMachine")} onClose={onClose} testId="rename-machine">
            <form onSubmit={submit} className="dialog-form">
                <input className="input" autoFocus value={name} placeholder={placeholder} maxLength={100} onChange={(e) => setName(e.target.value)} aria-label={t("machineName")} data-testid="machine-name-input" />
                <p className="dialog-hint">{t("renameMachineHint")}</p>
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={busy} data-testid="machine-name-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
