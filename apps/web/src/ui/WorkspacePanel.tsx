import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { locale, t, type MessageKey } from "@/i18n";
import { relativeTime } from "@/sessions/sessionModel";
import {
    branchLabel,
    changeRows,
    commitRequest,
    crumbs,
    fileView,
    formatBytes,
    joinPath,
    parentPath,
    sortEntries,
    type DirEntry,
    type FileView,
    type ScmSnapshot,
} from "@/sessions/workspaceModel";
import { rpcProblem } from "@/sessions/rpcProblemModel";
import { sessionRpc } from "@/store/store";
import { IconAgents, IconLog, IconBack, IconChevron, IconClose, IconFile, IconFiles, IconGit, IconRetry } from "./icons";
import { CommitDialog, ChangesDialog, type LogEntry } from "./CommitView";
import { ChangeItem } from "./DiffView";
import { LogPanel } from "./LogPanel";
import { RunsPanel } from "./RunsPanel";

export type PanelId = "files" | "git" | "agents" | "log";
export const PANELS: { id: PanelId; label: MessageKey; Icon: typeof IconFiles }[] = [
    { id: "git", label: "panelGit", Icon: IconGit },
    { id: "files", label: "panelFiles", Icon: IconFiles },
    { id: "agents", label: "panelAgents", Icon: IconAgents },
    { id: "log", label: "panelLog", Icon: IconLog },
];
const pickPanels = (...ids: PanelId[]) => PANELS.filter((p) => ids.includes(p.id));
/** Panels with their own button beside Chat and Live CLI. */
export const TAB_PANELS = pickPanels("git");
/** Panels in the session's ⋯ menu. Agents is in neither: only a machine's run list links to it. */
export const MENU_PANELS = pickPanels("files", "log");

const errText = (e: unknown) => {
    const problem = rpcProblem(e);
    if (problem) return t(problem);
    return e instanceof Error && e.message ? e.message : t("sessionUnreachable");
};

/** The right-hand panel of a session (full screen on phones). */
export function WorkspacePanel({
    sid,
    root,
    machineId,
    agent,
    logPath,
    panel,
    initialFile,
    onClose,
}: {
    sid: string;
    root: string;
    machineId: string | null;
    agent: string | null;
    logPath: string | null;
    panel: PanelId;
    initialFile?: string;
    onClose?: () => void;
}) {
    const current = PANELS.find((p) => p.id === panel) ?? PANELS[0]!;
    return (
        <aside className="side-panel" data-testid={`panel-${panel}`}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <current.Icon size={16} />
                    {t(current.label)}
                </h2>
                {onClose && (
                    <button className="icon-btn icon-btn-small" onClick={onClose} aria-label={t("backToChat")} title={t("backToChat")} data-testid="panel-close">
                        <IconClose size={16} />
                    </button>
                )}
            </div>
            {panel === "log" ? (
                <LogPanel machineId={machineId} logPath={logPath} />
            ) : panel === "agents" ? (
                <RunsPanel sid={sid} machineId={machineId} agent={agent} />
            ) : !root || !machineId ? (
                <p className="panel-note">{t(root ? "sessionUnreachable" : "noSessionFolder")}</p>
            ) : panel === "files" ? (
                <FilesPanel machineId={machineId} root={root} initialFile={initialFile} />
            ) : (
                <GitPanel key={JSON.stringify([machineId, root])} machineId={machineId} root={root} />
            )}
        </aside>
    );
}

// ---- files ----

function FilesPanel({ machineId, root, initialFile }: { machineId: string; root: string; initialFile?: string }) {
    const [dir, setDir] = useState(root);
    const [entries, setEntries] = useState<DirEntry[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [file, setFile] = useState<{ path: string; view: FileView | null; error: string | null } | null>(null);

    const load = useCallback(
        async (path: string) => {
            setError(null);
            setEntries(null);
            try {
                const r = await sessionRpc<{ entries: DirEntry[] }>(machineId, "listDirectory", { path });
                setEntries(sortEntries(r.entries ?? []));
            } catch (e) {
                setError(errText(e));
            }
        },
        [machineId],
    );
    useEffect(() => void load(dir), [load, dir]);

    const open = useCallback(async (path: string) => {
        setFile({ path, view: null, error: null });
        try {
            const r = await sessionRpc<{ content: string }>(machineId, "readFile", { path });
            setFile({ path, view: fileView(path, r.content ?? ""), error: null });
        } catch (e) {
            setFile({ path, view: null, error: errText(e) });
        }
    }, [machineId]);
    useEffect(() => {
        if (initialFile) void open(joinPath(root, initialFile));
    }, [initialFile, open, root]);

    if (file) return <FileViewer path={file.path} root={root} view={file.view} error={file.error} onBack={() => setFile(null)} />;

    const up = parentPath(dir, root);
    return (
        <div className="panel-body">
            <div className="crumbs">
                <button className="crumb" onClick={() => setDir(root)}>
                    {root.split("/").filter(Boolean).pop() ?? "/"}
                </button>
                {crumbs(dir, root).map((c) => (
                    <span key={c.path} className="crumb-wrap">
                        <IconChevron size={12} />
                        <button className="crumb" onClick={() => setDir(c.path)}>
                            {c.name}
                        </button>
                    </span>
                ))}
                <button className="icon-btn icon-btn-small crumb-refresh" onClick={() => void load(dir)} aria-label={t("refresh")} title={t("refresh")}>
                    <IconRetry size={15} />
                </button>
            </div>
            {error && <p className="panel-note error">{error}</p>}
            {!entries && !error && <p className="panel-note">{t("loading")}</p>}
            {entries && (
                <ul className="file-list" data-testid="file-list">
                    {up && (
                        <li>
                            <button className="file-row" onClick={() => setDir(up)}>
                                <IconBack size={15} />
                                <span className="name">..</span>
                            </button>
                        </li>
                    )}
                    {entries.length === 0 && <li className="panel-note">{t("emptyFolder")}</li>}
                    {entries.map((e) => (
                        <li key={e.name}>
                            <button
                                className="file-row"
                                data-dir={e.type === "directory"}
                                data-ignored={e.gitIgnored || undefined}
                                data-testid={`file-${e.name}`}
                                onClick={() => (e.type === "directory" ? setDir(joinPath(dir, e.name)) : e.type === "file" ? void open(joinPath(dir, e.name)) : undefined)}
                            >
                                {e.type === "directory" ? <IconFiles size={15} /> : <IconFile size={15} />}
                                <span className="name">{e.name}</span>
                                {e.type === "file" && e.size != null && <span className="size">{formatBytes(e.size)}</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function FileViewer({ path, root, view, error, onBack }: { path: string; root: string; view: FileView | null; error: string | null; onBack: () => void }) {
    const rel = path.startsWith(root + "/") ? path.slice(root.length + 1) : path;
    return (
        <div className="panel-body">
            <div className="crumbs">
                <button className="icon-btn icon-btn-small" onClick={onBack} aria-label={t("back")} data-testid="file-back">
                    <IconBack size={15} />
                </button>
                <span className="mono file-title">{rel}</span>
            </div>
            {error && <p className="panel-note error">{error}</p>}
            {!view && !error && <p className="panel-note">{t("loading")}</p>}
            {view?.kind === "binary" && <p className="panel-note">{t("binaryFile").replace("{size}", formatBytes(view.bytes))}</p>}
            {view?.kind === "image" && (
                <div className="file-image">
                    <img src={view.src} alt={rel} />
                </div>
            )}
            {view?.kind === "text" && (
                <pre className="code-view" data-testid="file-text">
                    {view.text.replace(/\n$/, "").split("\n").map((line, i) => (
                        <div key={i} className="code-line">
                            <span className="ln">{i + 1}</span>
                            <span className="lc">{line || " "}</span>
                        </div>
                    ))}
                </pre>
            )}
        </div>
    );
}

// ---- git ----

function GitPanel({ machineId, root }: { machineId: string; root: string }) {
    const [snap, setSnap] = useState<ScmSnapshot | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [log, setLog] = useState<LogEntry[] | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [logError, setLogError] = useState<string | null>(null);
    const [history, setHistory] = useState(false);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [commitError, setCommitError] = useState<string | null>(null);
    const [shown, setShown] = useState<LogEntry | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const r = await sessionRpc<{ snapshot?: ScmSnapshot }>(machineId, "scm.status.snapshot", { cwd: root });
            setSnap(r.snapshot ?? null);
            if (r.snapshot?.repo.isRepo) {
                setLogError(null);
                try {
                    const l = await sessionRpc<{ entries?: LogEntry[] }>(machineId, "scm.log.list", { cwd: root, limit: 30 });
                    setLog(l.entries ?? []);
                } catch (e) {
                    setLogError(errText(e));
                }
            }
        } catch (e) {
            setError(errText(e));
        }
    }, [machineId, root]);
    useEffect(() => void load(), [load]);

    const rows = useMemo(() => (snap ? changeRows(snap) : []), [snap]);

    const commit = async (e: FormEvent) => {
        e.preventDefault();
        if (!message.trim()) return;
        setBusy(true);
        setCommitError(null);
        try {
            await sessionRpc(machineId, "scm.commit.create", commitRequest(root, message, null), 60_000);
            setMessage("");
            setOpen(null);
            await load();
        } catch (err) {
            setCommitError(errText(err));
        } finally {
            setBusy(false);
        }
    };

    if (error)
        return (
            <div className="panel-body">
                <p className="panel-note error">{error}</p>
                <button className="btn btn-small" onClick={() => void load()}>
                    {t("retry")}
                </button>
            </div>
        );
    if (!snap) return <p className="panel-note">{t("loading")}</p>;
    if (!snap.repo.isRepo) return <p className="panel-note">{t("notARepo")}</p>;

    const b = snap.branch;
    return (
        <div className="panel-body git-panel">
            <div className="git-branch" data-testid="git-branch">
                <IconGit size={15} />
                <span className="mono">{branchLabel(b)}</span>
                {b.ahead > 0 && <span className="git-count">↑{b.ahead}</span>}
                {b.behind > 0 && <span className="git-count">↓{b.behind}</span>}
                {b.upstream && <span className="git-upstream mono">{b.upstream}</span>}
                <button className="icon-btn icon-btn-small crumb-refresh" onClick={() => void load()} aria-label={t("refresh")} title={t("refresh")}>
                    <IconRetry size={15} />
                </button>
            </div>

            <div className="git-switch">
                <button aria-pressed={!history} onClick={() => setHistory(false)}>
                    {t("gitChanges")} ({rows.length})
                </button>
                <button aria-pressed={history} onClick={() => setHistory(true)}>
                    {t("gitHistory")}
                </button>
            </div>
            <div className="git-content" key={String(history)}>
                {!history ? (
                    <>
                        {rows.length === 0 && <p className="panel-note">{t("gitClean")}</p>}
                        <ul className="change-list" data-testid="git-changes">
                            {rows.map((r) => (
                                <li key={r.path}>
                                    <ChangeItem row={r} onClick={() => setOpen(r.path)} />
                                </li>
                            ))}
                        </ul>

                        {rows.length > 0 && snap.capabilities?.writeCommit !== false && (
                            <form className="commit-box" onSubmit={commit}>
                                <textarea
                                    className="input"
                                    rows={2}
                                    value={message}
                                    placeholder={t("commitMessage")}
                                    onChange={(e) => setMessage(e.target.value)}
                                    data-testid="commit-message"
                                />
                                {commitError && <p className="dialog-error">{commitError}</p>}
                                <button className="btn btn-primary btn-small" disabled={busy || !message.trim()} data-testid="commit">
                                    {busy ? t("committing") : t("commitAll")}
                                </button>
                            </form>
                        )}
                    </>
                ) : logError ? (
                    <p className="panel-note error">{logError}</p>
                ) : !log ? (
                    <p className="panel-note">{t("loading")}</p>
                ) : !log.length ? (
                    <p className="panel-note">{t("logEmpty")}</p>
                ) : (
                    <ul className="change-list" data-testid="git-log">
                        {log.map((c) => (
                            <li key={c.sha}>
                                <button className="change-row git-entry" onClick={() => setShown(c)} data-testid={`commit-${c.shortSha}`}>
                                    <strong>{c.subject}</strong>
                                    <span className="mono sha">{c.shortSha}</span>
                                    <span className="name">{c.authorName}</span>
                                    <span className="size">{relativeTime(c.timestamp * (c.timestamp < 1e12 ? 1000 : 1), Date.now(), locale)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {open && <ChangesDialog machineId={machineId} root={root} rows={rows} initial={open} onClose={() => setOpen(null)} />}
            {shown && <CommitDialog machineId={machineId} root={root} commit={shown} onClose={() => setShown(null)} />}
        </div>
    );
}
