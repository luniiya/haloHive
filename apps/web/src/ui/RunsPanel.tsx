import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Link } from "react-router";

import { locale, t, type MessageKey } from "@/i18n";
import { canStart, formatDuration, machineRunRows, resultText, RUN_INTENTS, runRows, runStartRequest, type MachineRunEntry, type MachineRunRow, type RunIntent, type RunRow, type RunState, type RunStatus } from "@/sessions/runsModel";
import { parseMetadata, relativeTime, sessionTitle } from "@/sessions/sessionModel";
import { detectAgents, machineCall, sessionRpc, useStore } from "@/store/store";
import { IconRetry } from "./icons";
import { agentName } from "./NewSessionScreen";

const INTENT_LABEL: Record<RunIntent, MessageKey> = { review: "runIntentReview", plan: "runIntentPlan", delegate: "runIntentDelegate" };
const INTENT_HINT: Record<RunIntent, MessageKey> = { review: "runHintReview", plan: "runHintPlan", delegate: "runHintDelegate" };
const STATUS_LABEL: Record<RunStatus, MessageKey> = {
    running: "runStatusRunning",
    succeeded: "runStatusSucceeded",
    failed: "runStatusFailed",
    cancelled: "runStatusCancelled",
    timeout: "runStatusTimeout",
};
const POLL_MS = 3000;

const errText = (e: unknown) => (e instanceof Error && e.message && e.message !== "offline" ? e.message : t("sessionUnreachable"));
const intentLabel = (i: string) => (i in INTENT_LABEL ? t(INTENT_LABEL[i as RunIntent]) : i);

/** Sub-agents of a session: review, plan and delegate runs, with a launcher. */
export function RunsPanel({ sid, machineId, agent }: { sid: string; machineId: string | null; agent: string | null }) {
    const [rows, setRows] = useState<RunRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [launching, setLaunching] = useState(false);

    const load = useCallback(async () => {
        try {
            const r = await sessionRpc<{ runs: RunState[] }>(sid, "execution.run.list", {});
            setRows(runRows(r.runs ?? []));
            setError(null);
        } catch (e) {
            setError(errText(e));
        }
    }, [sid]);

    useEffect(() => void load(), [load]);
    const anyActive = !!rows?.some((r) => r.active);
    useEffect(() => {
        if (!anyActive) return;
        const id = window.setInterval(() => void load(), POLL_MS);
        return () => window.clearInterval(id);
    }, [anyActive, load]);

    if (error && !rows)
        return (
            <div className="panel-body">
                <p className="panel-note error">{error}</p>
                <button className="btn btn-small" onClick={() => void load()}>
                    {t("retry")}
                </button>
            </div>
        );
    if (!rows) return <p className="panel-note">{t("loading")}</p>;

    return (
        <div className="panel-body">
            <div className="runs-head">
                <h3 className="panel-section">
                    {t("panelAgents")} <span className="count">{rows.length}</span>
                </h3>
                <span className="spacer" />
                <button className="icon-btn icon-btn-small" onClick={() => void load()} aria-label={t("refresh")} title={t("refresh")}>
                    <IconRetry size={15} />
                </button>
                {!launching && (
                    <button className="btn btn-small" onClick={() => setLaunching(true)} data-testid="new-run">
                        {t("newRun")}
                    </button>
                )}
            </div>

            {launching && (
                <RunLauncher
                    sid={sid}
                    machineId={machineId}
                    agent={agent}
                    onCancel={() => setLaunching(false)}
                    onStarted={(runId) => {
                        setLaunching(false);
                        setOpen(runId);
                        void load();
                    }}
                />
            )}

            {rows.length === 0 && !launching && <p className="panel-note">{t("runsEmpty")}</p>}
            <ul className="change-list run-list" data-testid="run-list">
                {rows.map((r) => (
                    <li key={r.id}>
                        <button className="change-row run-row" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} data-testid={`run-${r.id}`}>
                            <span className="run-dot" data-status={r.active ? "active" : r.status} aria-hidden />
                            <span className="name">
                                {r.title ?? intentLabel(r.intent)}
                                <span className="dir">
                                    {r.title ? `${intentLabel(r.intent)} · ` : ""}
                                    {agentName(r.agent)}
                                </span>
                            </span>
                            <span className="size">{r.active ? formatDuration(Date.now() - r.startedAt) : relativeTime(r.startedAt, Date.now(), locale)}</span>
                        </button>
                        {open === r.id && <RunDetail sid={sid} row={r} onChanged={() => void load()} />}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function RunDetail({ sid, row, onChanged }: { sid: string; row: RunRow; onChanged: () => void }) {
    const [result, setResult] = useState<string | null | undefined>(undefined);
    const [error, setError] = useState<string | null>(null);
    const [stopping, setStopping] = useState(false);

    useEffect(() => {
        let live = true;
        sessionRpc<{ latestToolResult?: unknown }>(sid, "execution.run.get", { runId: row.id })
            .then((r) => live && setResult(resultText(r.latestToolResult)))
            .catch((e) => live && setError(errText(e)));
        return () => {
            live = false;
        };
        // refetch when the run finishes
    }, [sid, row.id, row.status]);

    const stop = async () => {
        setStopping(true);
        try {
            await sessionRpc(sid, "execution.run.stop", { runId: row.id });
            onChanged();
        } catch (e) {
            setError(errText(e));
        } finally {
            setStopping(false);
        }
    };

    const took = row.finishedAt ? formatDuration(row.finishedAt - row.startedAt) : null;
    return (
        <div className="run-detail" data-testid="run-detail">
            <div className="run-meta">
                <span data-status={row.status}>{t(STATUS_LABEL[row.status] ?? "runStatusRunning")}</span>
                {took && <span>{took}</span>}
                <span className="spacer" />
                {row.active && (
                    <button className="btn btn-small" disabled={stopping} onClick={() => void stop()} data-testid="run-stop">
                        {t("stop")}
                    </button>
                )}
            </div>
            {row.error && <p className="panel-note error">{row.error}</p>}
            {error && <p className="panel-note error">{error}</p>}
            {result === undefined && !error ? (
                <p className="panel-note">{t("loading")}</p>
            ) : result ? (
                <pre className="code-view run-result" data-testid="run-result">
                    {result}
                </pre>
            ) : (
                !error && <p className="panel-note">{t("runNoOutput")}</p>
            )}
        </div>
    );
}

function RunLauncher({ sid, machineId, agent, onCancel, onStarted }: { sid: string; machineId: string | null; agent: string | null; onCancel: () => void; onStarted: (runId: string) => void }) {
    const [intent, setIntent] = useState<RunIntent>("review");
    const [agents, setAgents] = useState<string[]>(agent ? [agent] : []);
    const [picked, setPicked] = useState(agent ?? "");
    const [instructions, setInstructions] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!machineId) return;
        let live = true;
        void detectAgents(machineId).then((found) => {
            if (!live || !found.length) return;
            setAgents(agent && !found.includes(agent) ? [agent, ...found] : found);
            setPicked((p) => p || found[0] || "");
        });
        return () => {
            live = false;
        };
    }, [machineId, agent]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!canStart(intent, picked, instructions)) return;
        setBusy(true);
        setError(null);
        try {
            const r = await sessionRpc<{ runId: string }>(sid, "execution.run.start", runStartRequest({ intent, agent: picked, instructions, sessionId: sid }), 60_000);
            onStarted(r.runId);
        } catch (err) {
            setError(errText(err));
            setBusy(false);
        }
    };

    return (
        <form className="run-launcher" onSubmit={submit} data-testid="run-launcher">
            <div className="choice-row" role="radiogroup" aria-label={t("newRun")}>
                {RUN_INTENTS.map((i) => (
                    <button key={i} type="button" className="choice" role="radio" aria-checked={intent === i} aria-pressed={intent === i} onClick={() => setIntent(i)} data-testid={`run-intent-${i}`}>
                        {t(INTENT_LABEL[i])}
                    </button>
                ))}
            </div>
            <p className="field-note">{t(INTENT_HINT[intent])}</p>
            {agents.length > 1 && (
                <div className="choice-row" role="radiogroup" aria-label={t("agent")}>
                    {agents.map((a) => (
                        <button key={a} type="button" className="choice" role="radio" aria-checked={picked === a} aria-pressed={picked === a} onClick={() => setPicked(a)} data-testid={`run-agent-${a}`}>
                            {agentName(a)}
                        </button>
                    ))}
                </div>
            )}
            <textarea
                className="input"
                rows={3}
                value={instructions}
                placeholder={intent === "review" ? t("runInstructionsOptional") : t("runInstructions")}
                onChange={(e) => setInstructions(e.target.value)}
                data-testid="run-instructions"
            />
            {error && <p className="dialog-error">{error}</p>}
            <div className="run-actions">
                <button type="button" className="btn btn-small" onClick={onCancel}>
                    {t("cancel")}
                </button>
                <button className="btn btn-primary btn-small" disabled={busy || !canStart(intent, picked, instructions)} data-testid="run-start">
                    {busy ? t("starting") : t("startRun")}
                </button>
            </div>
        </form>
    );
}

/** Every sub-agent run on a machine (its daemon's run registry), linking to the session that owns it. */
export function MachineRuns({ machineId }: { machineId: string }) {
    const [rows, setRows] = useState<MachineRunRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [stopping, setStopping] = useState<string | null>(null);
    const sessions = useStore((s) => s.sessions);

    const load = useCallback(async () => {
        try {
            const r = await machineCall<{ runs?: MachineRunEntry[] }>(machineId, "daemon.executionRuns.list", {});
            setRows(machineRunRows(r.runs ?? []));
            setError(null);
        } catch (e) {
            setError(errText(e));
        }
    }, [machineId]);

    useEffect(() => void load(), [load]);
    const anyActive = !!rows?.some((r) => r.active);
    useEffect(() => {
        if (!anyActive) return;
        const id = window.setInterval(() => void load(), POLL_MS);
        return () => window.clearInterval(id);
    }, [anyActive, load]);

    const stop = async (r: MachineRunRow) => {
        setStopping(r.id);
        try {
            await sessionRpc(r.sessionId, "execution.run.stop", { runId: r.id });
            await load();
        } catch (e) {
            setError(errText(e));
        } finally {
            setStopping(null);
        }
    };

    return (
        <section className="machine-section" data-testid="machine-runs">
            <div className="section-head">
                <h2>{t("panelAgents")}</h2>
                <button className="icon-btn icon-btn-small" onClick={() => void load()} aria-label={t("refresh")} title={t("refresh")}>
                    <IconRetry size={15} />
                </button>
            </div>
            {error && <p className="field-note error">{error}</p>}
            {!rows && !error && <p className="field-note">{t("loading")}</p>}
            {rows?.length === 0 && <p className="field-note">{t("runsEmpty")}</p>}
            {rows?.map((r) => {
                const row = sessions[r.sessionId];
                const session = row ? sessionTitle(parseMetadata(row.metadata)) : null;
                return (
                    <div key={r.id} className="machine-run">
                        <Link to={`/s/${r.sessionId}?panel=agents`} className="session-item" data-testid={`machine-run-${r.id}`}>
                            <span className="dot" data-status={r.active ? "working" : r.status === "failed" || r.status === "timeout" ? "failed" : "offline"} />
                            <span className="title">{r.title ?? intentLabel(r.intent)}</span>
                            <span className="when">{r.active ? formatDuration(Date.now() - r.startedAt) : t(STATUS_LABEL[r.status] ?? "runStatusRunning")}</span>
                            <span className="meta">{[agentName(r.agent), session || r.sessionId.slice(0, 8)].filter(Boolean).join(" · ")}</span>
                        </Link>
                        {r.active && (
                            <button className="btn btn-small" disabled={stopping === r.id} onClick={() => void stop(r)} data-testid={`machine-run-stop-${r.id}`}>
                                {t("stop")}
                            </button>
                        )}
                    </div>
                );
            })}
        </section>
    );
}
