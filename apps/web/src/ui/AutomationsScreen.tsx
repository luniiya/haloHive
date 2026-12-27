import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { automationsApi } from "@/api/automations";
import { locale, t, type MessageKey } from "@/i18n";
import {
    automationBody,
    draftProblems,
    isRunLive,
    readTemplate,
    scheduleDraft,
    sortAutomations,
    type Automation,
    type AutomationDraft,
    type AutomationRun,
    type AutomationRunState,
    type IntervalUnit,
    type ScheduleDraft,
} from "@/sessions/automationsModel";
import { PERMISSION_MODES, type PermissionMode } from "@/sessions/controlsModel";
import { expandHome, machineList, recentFolders, shortenHome, type MachineInfo } from "@/sessions/newSessionModel";
import { detectAgents, setAutomationCount, useStore } from "@/store/store";
import { modeLabel } from "./SessionControls";
import { Dialog } from "./Dialog";
import { IconBack } from "./icons";
import { InfoSection, useMachines } from "./MachinesScreen";
import { agentName } from "./NewSessionScreen";

const RUN_LABEL: Record<AutomationRunState, MessageKey> = {
    queued: "autoRunQueued",
    claimed: "autoRunClaimed",
    running: "autoRunRunning",
    succeeded: "autoRunSucceeded",
    failed: "autoRunFailed",
    cancelled: "autoRunCancelled",
    expired: "autoRunExpired",
};
const UNITS: IntervalUnit[] = ["minutes", "hours", "days"];
const UNIT_INTL: Record<IntervalUnit, string> = { minutes: "minute", hours: "hour", days: "day" };
const POLL_MS = 4000;

const when = (at: number | null) => (at ? new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—");
const unitText = (n: number, unit: IntervalUnit) => new Intl.NumberFormat(locale, { style: "unit", unit: UNIT_INTL[unit], unitDisplay: "long" }).format(n);
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function scheduleText(a: Pick<Automation, "schedule">): string {
    const d = scheduleDraft(a.schedule);
    if (d.kind === "interval") return t("autoEvery").replace("{n}", unitText(d.every, d.unit));
    if (d.kind === "cron") return `cron ${d.expr}`;
    return t("autoManual");
}

function nextText(a: Automation): string {
    if (!a.enabled) return t("autoPaused");
    if (a.schedule.kind === "manual" || !a.nextRunAt) return t("autoManual");
    return when(a.nextRunAt);
}

function useAutomations() {
    const [list, setList] = useState<Automation[] | null>(null);
    const [failed, setFailed] = useState(false);
    const load = useCallback(() => {
        automationsApi
            .list()
            .then((r) => (setList(sortAutomations(r)), setAutomationCount(r.length), setFailed(false)))
            .catch(() => setFailed(true));
    }, []);
    useEffect(load, [load]);
    return { list, failed, reload: load, setList };
}

const BackHead = ({ to }: { to: string }) => (
    <header className="session-head">
        <Link to={to} className={to === "/" ? "icon-btn mobile-only" : "icon-btn"} aria-label={t("back")}>
            <IconBack />
        </Link>
    </header>
);

/** Every automation, with a quick pause switch. */
export function AutomationsScreen() {
    const { list, failed, setList } = useAutomations();
    const { rows } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [error, setError] = useState(false);

    const toggle = async (a: Automation) => {
        setError(false);
        try {
            const next = a.enabled ? await automationsApi.pause(a.id) : await automationsApi.resume(a.id);
            setList((l) => (l ? sortAutomations(l.map((x) => (x.id === a.id ? next : x))) : l));
        } catch {
            setError(true);
        }
    };

    return (
        <>
            <BackHead to="/" />
            <div className="page">
                <div className="column automations">
                    <div className="page-title">
                        <h1>{t("automations")}</h1>
                        <Link to="/automations/new" className="btn btn-small btn-primary" data-testid="new-automation">
                            {t("newAutomation")}
                        </Link>
                    </div>
                    {(failed || error) && <p className="error">{t(failed ? "errGeneric" : "actionFailed")}</p>}
                    {list && list.length === 0 && (
                        <div className="inbox-empty" data-testid="automations-empty">
                            <strong>{t("noAutomations")}</strong>
                            <span>{t("noAutomationsHint")}</span>
                        </div>
                    )}
                    <div className="automation-list">
                        {list?.map((a) => {
                            const tpl = readTemplate(a.templateCiphertext);
                            const m = machines.find((x) => x.id === a.assignments[0]?.machineId);
                            return (
                                <div key={a.id} className="automation-row" data-enabled={a.enabled} data-testid={`automation-${a.id}`}>
                                    <Link to={`/automations/${a.id}`} className="session-item">
                                        <span className="title">{a.name}</span>
                                        <span className="when">{nextText(a)}</span>
                                        <span className="meta">
                                            {scheduleText(a)}
                                            {m ? ` · ${m.host}` : ""}
                                            {tpl?.directory ? ` · ${shortenHome(tpl.directory, m?.homeDir ?? null)}` : ""}
                                        </span>
                                    </Link>
                                    <button
                                        className="toggle"
                                        role="switch"
                                        aria-checked={a.enabled}
                                        aria-label={a.enabled ? t("autoPause") : t("autoResume")}
                                        title={a.enabled ? t("autoPause") : t("autoResume")}
                                        onClick={() => void toggle(a)}
                                        data-testid={`automation-toggle-${a.id}`}
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </>
    );
}

/** One automation: what it does, when it runs next, its recent runs. */
export function AutomationScreen() {
    const { id = "" } = useParams();
    const navigate = useNavigate();
    const { rows } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [a, setA] = useState<Automation | null | undefined>(undefined);
    const [runs, setRuns] = useState<AutomationRun[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const load = useCallback(async () => {
        try {
            const [auto, r] = await Promise.all([automationsApi.get(id), automationsApi.runs(id)]);
            setA(auto);
            setRuns(r.runs);
        } catch {
            setA((cur) => (cur === undefined ? null : cur));
        }
    }, [id]);
    useEffect(() => void load(), [load]);
    const live = !!runs?.some(isRunLive);
    useEffect(() => {
        if (!live) return;
        const timer = window.setInterval(() => void load(), POLL_MS);
        return () => window.clearInterval(timer);
    }, [live, load]);

    const act = async (work: () => Promise<unknown>, after?: () => void) => {
        setBusy(true);
        setError(null);
        try {
            await work();
            after ? after() : await load();
        } catch {
            setError(t("actionFailed"));
        } finally {
            setBusy(false);
        }
    };

    if (!a)
        return (
            <>
                <BackHead to="/automations" />
                <div className="page">
                    <div className="column">{a === null && <p className="error">{t("automationNotFound")}</p>}</div>
                </div>
            </>
        );

    const tpl = readTemplate(a.templateCiphertext);
    const m = machines.find((x) => x.id === a.assignments[0]?.machineId);
    const info: [string, string, boolean?][] = [
        [t("autoSchedule"), scheduleText(a) + (a.schedule.timezone && a.schedule.kind !== "manual" ? ` (${a.schedule.timezone})` : "")],
        [t("autoNextRun"), nextText(a)],
        [t("autoLastRun"), when(a.lastRunAt)],
        [t("machine"), m?.host ?? a.assignments[0]?.machineId ?? "—"],
        [t("folder"), tpl?.directory ? shortenHome(tpl.directory, m?.homeDir ?? null) : "—", true],
        [t("agent"), tpl?.agent ? agentName(tpl.agent) : "—"],
    ];

    return (
        <>
            <BackHead to="/automations" />
            <div className="page">
                <div className="column machine automation">
                    <div className="page-title">
                        <h1 data-testid="automation-name">{a.name}</h1>
                        <Link to={`/automations/${a.id}/edit`} className="btn btn-small" data-testid="automation-edit">
                            {t("edit")}
                        </Link>
                    </div>
                    {!a.enabled && <p className="field-note">{t("autoPausedHint")}</p>}
                    {error && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}
                    <section className="machine-section machine-actions">
                        <button className="btn btn-primary" disabled={busy || !a.enabled} onClick={() => void act(() => automationsApi.runNow(a.id))} data-testid="automation-run-now">
                            {t("autoRunNow")}
                        </button>
                        <button className="btn" disabled={busy} onClick={() => void act(() => (a.enabled ? automationsApi.pause(a.id) : automationsApi.resume(a.id)))} data-testid="automation-pause">
                            {a.enabled ? t("autoPause") : t("autoResume")}
                        </button>
                    </section>

                    {tpl?.prompt && (
                        <section className="machine-section">
                            <h2>{t("autoPrompt")}</h2>
                            <p className="automation-prompt">{tpl.prompt}</p>
                        </section>
                    )}

                    <section className="machine-section">
                        <h2>{t("autoRuns")}</h2>
                        {runs && runs.length === 0 && <p className="field-note">{t("autoNoRuns")}</p>}
                        <div className="run-history" data-testid="automation-runs">
                            {runs?.map((r) => (
                                <div key={r.id} className="automation-run" data-state={r.state}>
                                    <span className="run-dot" data-status={isRunLive(r) ? "active" : r.state === "succeeded" ? "succeeded" : r.state === "failed" || r.state === "expired" ? "failed" : "cancelled"} aria-hidden />
                                    <span className="state">{t(RUN_LABEL[r.state])}</span>
                                    <span className="when">{when(r.startedAt ?? r.scheduledAt)}</span>
                                    {r.producedSessionId && (
                                        <Link to={`/s/${r.producedSessionId}`} className="link-btn">
                                            {t("autoOpenSession")}
                                        </Link>
                                    )}
                                    {(r.errorMessage || r.errorCode) && <span className="run-error">{r.errorMessage || r.errorCode}</span>}
                                </div>
                            ))}
                        </div>
                    </section>

                    <InfoSection title={t("details")} rows={info} />

                    <section className="machine-section machine-actions">
                        <button className="btn btn-danger" onClick={() => setConfirmDelete(true)} data-testid="automation-delete">
                            {t("delete")}
                        </button>
                    </section>
                </div>
            </div>
            {confirmDelete && (
                <Dialog title={t("deleteAutomation")} onClose={() => !busy && setConfirmDelete(false)} testId="confirm-delete">
                    <p className="dialog-text">{t("deleteAutomationConfirm")}</p>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button className="btn" disabled={busy} onClick={() => setConfirmDelete(false)}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-danger" disabled={busy} data-testid="confirm" onClick={() => void act(() => automationsApi.remove(a.id), () => navigate("/automations"))}>
                            {t("delete")}
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );
}

const PROBLEM_LABEL: Record<string, MessageKey> = { interval: "autoBadInterval", cron: "autoBadCron" };

/** Create (`/automations/new`) or edit (`/automations/:id/edit`). */
export function AutomationEditScreen() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { rows } = useMachines();
    const sessions = useStore((s) => s.sessions);
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [params] = useSearchParams();
    const [existing, setExisting] = useState<Automation | null | undefined>(id ? undefined : null);
    const [draft, setDraft] = useState<AutomationDraft>({ name: "", machineId: id ? "" : (params.get("machine") ?? ""), directory: "", agent: (!id && params.get("agent")) || "claude", permissionMode: "default", prompt: "", schedule: { kind: "interval", every: 1, unit: "days" }, enabled: true });
    const [folder, setFolder] = useState(id ? "" : (params.get("folder") ?? ""));
    const [agents, setAgents] = useState<string[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tried, setTried] = useState(false);
    const set = (patch: Partial<AutomationDraft>) => setDraft((d) => ({ ...d, ...patch }));

    useEffect(() => {
        if (!id) return;
        automationsApi
            .get(id)
            .then((a) => {
                const tpl = readTemplate(a.templateCiphertext);
                setExisting(a);
                setDraft({
                    name: a.name,
                    machineId: a.assignments[0]?.machineId ?? "",
                    directory: tpl?.directory ?? "",
                    agent: tpl?.agent || "claude",
                    permissionMode: tpl?.permissionMode ?? "default",
                    prompt: tpl?.prompt ?? "",
                    schedule: scheduleDraft(a.schedule),
                    enabled: a.enabled,
                });
                setFolder(tpl?.directory ?? "");
            })
            .catch(() => setExisting(null));
    }, [id]);

    // default to the first online machine for a new automation
    useEffect(() => {
        if (draft.machineId || !machines.length || (id && existing === undefined)) return;
        set({ machineId: (machines.find((m) => m.online) ?? machines[0]!).id });
    }, [machines, draft.machineId, id, existing]);

    const machine: MachineInfo | undefined = machines.find((m) => m.id === draft.machineId);
    // show a loaded folder as ~/… once the machine (and its home) is known
    const home = machine?.homeDir ?? null;
    useEffect(() => {
        if (home) setFolder((f) => (f.startsWith("/") ? shortenHome(f, home) : f));
    }, [home, existing]);
    useEffect(() => {
        if (!machine?.online) return setAgents(null);
        let live = true;
        void detectAgents(machine.id).then((found) => live && setAgents(found));
        return () => {
            live = false;
        };
    }, [machine?.id, machine?.online]);

    const folders = useMemo(() => (draft.machineId ? recentFolders(Object.values(sessions), draft.machineId) : []), [sessions, draft.machineId]);
    const full = { ...draft, directory: machine ? expandHome(folder, machine.homeDir) : folder };
    const problems = draftProblems(full);
    const agentChoices = agents?.length ? (agents.includes(draft.agent) ? agents : [draft.agent, ...agents]) : [draft.agent];
    const readOnlyTemplate = existing ? readTemplate(existing.templateCiphertext) === null : false;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (problems.length || readOnlyTemplate) return;
        setBusy(true);
        setError(null);
        try {
            const body = automationBody(full, existing?.schedule.timezone || timezone(), Date.now());
            const saved = existing ? await automationsApi.update(existing.id, body) : await automationsApi.create(body);
            navigate(`/automations/${saved.id}`, { replace: true });
        } catch (err) {
            setError(err instanceof Error && /schedule/i.test(err.message) ? t("autoBadCron") : t("actionFailed"));
            setBusy(false);
        }
    };

    if (id && !existing)
        return (
            <>
                <BackHead to="/automations" />
                <div className="page">
                    <div className="column">{existing === null && <p className="error">{t("automationNotFound")}</p>}</div>
                </div>
            </>
        );

    const sched = draft.schedule;
    const setSched = (s: ScheduleDraft) => set({ schedule: s });
    const bad = (p: string) => tried && problems.includes(p as never);

    return (
        <>
            <BackHead to={existing ? `/automations/${existing.id}` : "/automations"} />
            <div className="page">
                <form className="column new-session automation-form" onSubmit={submit} noValidate>
                    <h1>{existing ? t("editAutomation") : t("newAutomation")}</h1>
                    {readOnlyTemplate && <p className="error">{t("autoEncrypted")}</p>}

                    <label className="field">
                        <span>{t("autoName")}</span>
                        <input className="input" value={draft.name} maxLength={128} onChange={(e) => set({ name: e.target.value })} aria-invalid={bad("name")} data-testid="auto-name" />
                    </label>

                    <div className="field">
                        <span>{t("autoSchedule")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("autoSchedule")}>
                            {(["interval", "cron", "manual"] as const).map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    role="radio"
                                    className="choice"
                                    aria-checked={sched.kind === k}
                                    onClick={() => setSched(k === "interval" ? { kind: "interval", every: 1, unit: "days" } : k === "cron" ? { kind: "cron", expr: "0 9 * * 1-5" } : { kind: "manual" })}
                                    data-testid={`auto-kind-${k}`}
                                >
                                    {t(k === "interval" ? "autoKindInterval" : k === "cron" ? "autoKindCron" : "autoManual")}
                                </button>
                            ))}
                        </div>
                        {sched.kind === "interval" && (
                            <div className="interval-row">
                                <span>{t("autoEveryLabel")}</span>
                                <input
                                    className="input every"
                                    inputMode="numeric"
                                    value={sched.every || ""}
                                    onChange={(e) => setSched({ ...sched, every: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })}
                                    aria-invalid={bad("interval")}
                                    aria-label={t("autoEveryLabel")}
                                    data-testid="auto-every"
                                />
                                <select className="input" value={sched.unit} onChange={(e) => setSched({ ...sched, unit: e.target.value as IntervalUnit })} aria-label={t("autoUnit")} data-testid="auto-unit">
                                    {UNITS.map((u) => (
                                        <option key={u} value={u}>
                                            {unitText(2, u).replace(/^\S+\s*/, "")}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        {sched.kind === "cron" && (
                            <>
                                <input className="input mono-input" value={sched.expr} onChange={(e) => setSched({ kind: "cron", expr: e.target.value })} aria-invalid={bad("cron")} aria-label={t("autoKindCron")} spellCheck={false} autoCapitalize="off" data-testid="auto-cron" />
                                <p className="field-note">{t("autoCronHint").replace("{tz}", existing?.schedule.timezone || timezone())}</p>
                            </>
                        )}
                        {sched.kind === "manual" && <p className="field-note">{t("autoManualHint")}</p>}
                        {problems.filter((p) => tried && PROBLEM_LABEL[p]).map((p) => (
                            <p key={p} className="error">
                                {t(PROBLEM_LABEL[p]!)}
                            </p>
                        ))}
                    </div>

                    <div className="field">
                        <span>{t("machine")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("machine")}>
                            {machines.map((m) => (
                                <button key={m.id} type="button" role="radio" aria-checked={m.id === draft.machineId} className="choice" data-testid={`machine-${m.id}`} onClick={() => set({ machineId: m.id })}>
                                    <span className="dot" data-status={m.online ? "online" : "offline"} />
                                    {m.host}
                                </button>
                            ))}
                        </div>
                        {rows && machines.length === 0 && <p className="field-note">{t("noMachinesHint")}</p>}
                        {machine && !machine.online && <p className="field-note">{t("autoMachineOffline")}</p>}
                    </div>

                    <label className="field">
                        <span>{t("folder")}</span>
                        <input
                            className="input mono-input"
                            value={folder}
                            placeholder={machine?.homeDir ? "~/project" : "/path/to/project"}
                            onChange={(e) => setFolder(e.target.value)}
                            aria-invalid={bad("folder")}
                            autoCapitalize="off"
                            autoCorrect="off"
                            spellCheck={false}
                            data-testid="auto-folder"
                        />
                    </label>
                    {folders.length > 0 && (
                        <div className="choice-row folders" aria-label={t("recentFolders")}>
                            {folders.map((f) => {
                                const short = shortenHome(f, machine?.homeDir ?? null);
                                return (
                                    <button key={f} type="button" className="choice mono" aria-pressed={full.directory === f} onClick={() => setFolder(short)}>
                                        {short}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="field">
                        <span>{t("agent")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("agent")}>
                            {agentChoices.map((ag) => (
                                <button key={ag} type="button" role="radio" aria-checked={ag === draft.agent} className="choice" data-testid={`agent-${ag}`} onClick={() => set({ agent: ag })}>
                                    {agentName(ag)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <label className="field">
                        <span>{t("permissionMode")}</span>
                        <select className="input" value={draft.permissionMode} onChange={(e) => set({ permissionMode: e.target.value as PermissionMode })} data-testid="auto-mode">
                            {PERMISSION_MODES.map((m) => (
                                <option key={m} value={m}>
                                    {modeLabel(m)}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="field">
                        <span>{t("autoPrompt")}</span>
                        <textarea className="input textarea" rows={5} value={draft.prompt} placeholder={t("autoPromptHint")} onChange={(e) => set({ prompt: e.target.value })} aria-invalid={bad("prompt")} data-testid="auto-prompt" />
                    </label>

                    {tried && problems.some((p) => !PROBLEM_LABEL[p]) && <p className="error">{t("autoMissing")}</p>}
                    {error && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}
                    <div className="form-actions">
                        <button className="btn btn-primary" type="submit" disabled={busy || readOnlyTemplate} data-testid="auto-save">
                            {existing ? t("save") : t("createAutomation")}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}

