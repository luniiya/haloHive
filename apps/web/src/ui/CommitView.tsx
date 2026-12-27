import { useEffect, useState } from "react";

import { locale, t } from "@/i18n";
import { relativeTime } from "@/sessions/sessionModel";
import { commitBody, splitCommitDiff, type CommitFile } from "@/sessions/workspaceModel";
import { rpcProblem } from "@/sessions/rpcProblemModel";
import { sessionRpc } from "@/store/store";
import { ChangeItem, DiffView } from "./DiffView";
import { Dialog } from "./Dialog";
import { IconBack } from "./icons";

export type LogEntry = { sha: string; shortSha: string; authorName: string; timestamp: number; subject: string };

export type Loaded = { message: string; files: CommitFile[] } | { error: string } | null;

const errText = (e: unknown) => {
    const problem = rpcProblem(e);
    if (problem) return t(problem);
    return e instanceof Error && e.message ? e.message : t("sessionUnreachable");
};

const when = (c: LogEntry) => relativeTime(c.timestamp * (c.timestamp < 1e12 ? 1000 : 1), Date.now(), locale);

function useCommit(machineId: string, root: string, sha: string): Loaded {
    const [loaded, setLoaded] = useState<Loaded>(null);
    useEffect(() => {
        let live = true;
        setLoaded(null);
        sessionRpc<{ diff?: string }>(machineId, "scm.diff.commit", { cwd: root, commit: sha })
            .then((r) => live && setLoaded(splitCommitDiff(r.diff ?? "")))
            .catch((e) => live && setLoaded({ error: errText(e) }));
        return () => {
            live = false;
        };
    }, [machineId, root, sha]);
    return loaded;
}

/** The commit's message body (the subject is the title already) and who made it when. */
function CommitMeta({ commit, message }: { commit: LogEntry; message: string | null }) {
    const body = message ? commitBody(message) : "";
    return (
        <div className="commit-meta">
            <div className="commit-byline">
                <span className="mono sha">{commit.shortSha}</span>
                <span>{commit.authorName}</span>
                <span>{when(commit)}</span>
            </div>
            {body && <p className="commit-body">{body}</p>}
        </div>
    );
}

function FileList({ files, selected, onPick }: { files: CommitFile[]; selected: string | null; onPick: (path: string) => void }) {
    return (
        <>
            <h3 className="panel-section">{t("filesChanged").replace("{n}", String(files.length))}</h3>
            <ul className="change-list" data-testid="commit-files">
                {files.map((f) => (
                    <li key={f.path}>
                        <ChangeItem row={f} selected={f.path === selected} onClick={() => onPick(f.path)} />
                    </li>
                ))}
            </ul>
        </>
    );
}

type Source = { machineId: string; root: string; commit: LogEntry };

/** Desktop: a large popup, the commit's files on the left and the picked file's diff on the right. */
export function CommitDialog({ machineId, root, commit, onClose }: Source & { onClose: () => void }) {
    return <CommitDialogView commit={commit} loaded={useCommit(machineId, root, commit.sha)} onClose={onClose} />;
}

/** Phone: the commit as its own page in the panel; picking a file opens its diff as the next page. */
export function CommitPage({ machineId, root, commit, onBack }: Source & { onBack: () => void }) {
    return <CommitPageView commit={commit} loaded={useCommit(machineId, root, commit.sha)} onBack={onBack} />;
}

export function CommitDialogView({ commit, loaded, onClose }: { commit: LogEntry; loaded: Loaded; onClose: () => void }) {
    const [picked, setPicked] = useState<string | null>(null);
    const files = loaded && "files" in loaded ? loaded.files : [];
    const file = files.find((f) => f.path === picked) ?? files[0] ?? null;

    // arrow keys walk the file list
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (!file || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
        const i = files.indexOf(file) + (e.key === "ArrowDown" ? 1 : -1);
        const next = files[i];
        if (!next) return;
        e.preventDefault();
        setPicked(next.path);
    };

    return (
        <Dialog title={commit.subject} onClose={onClose} className="commit-dialog" closeButton testId="commit-dialog">
            <CommitMeta commit={commit} message={loaded && "message" in loaded ? loaded.message : null} />
            {!loaded && <p className="panel-note">{t("loading")}</p>}
            {loaded && "error" in loaded && <p className="panel-note error">{loaded.error}</p>}
            {loaded && "files" in loaded && (
                <div className="commit-split">
                    <div className="commit-files" onKeyDown={onKeyDown} tabIndex={-1} autoFocus>
                        <FileList files={files} selected={file?.path ?? null} onPick={setPicked} />
                    </div>
                    <div className="commit-diff">
                        {file ? (
                            <>
                                <div className="commit-diff-path mono">
                                    {file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
                                </div>
                                <DiffView key={file.path} text={file.diff} error={null} binary={file.binary} />
                            </>
                        ) : (
                            <p className="panel-note">{t("noDiff")}</p>
                        )}
                    </div>
                </div>
            )}
        </Dialog>
    );
}

export function CommitPageView({ commit, loaded, onBack }: { commit: LogEntry; loaded: Loaded; onBack: () => void }) {
    const [picked, setPicked] = useState<string | null>(null);
    const file = loaded && "files" in loaded ? loaded.files.find((f) => f.path === picked) : undefined;

    if (file)
        return (
            <div className="panel-body" data-testid="commit-file-page">
                <div className="crumbs">
                    <button className="icon-btn icon-btn-small" onClick={() => setPicked(null)} aria-label={t("back")} data-testid="commit-file-back">
                        <IconBack size={15} />
                    </button>
                    <span className="mono file-title">{file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}</span>
                </div>
                <DiffView text={file.diff} error={null} binary={file.binary} />
            </div>
        );

    return (
        <div className="panel-body" data-testid="commit-page">
            <div className="crumbs">
                <button className="icon-btn icon-btn-small" onClick={onBack} aria-label={t("back")} data-testid="commit-back">
                    <IconBack size={15} />
                </button>
                <span className="commit-page-title">{commit.subject}</span>
            </div>
            <CommitMeta commit={commit} message={loaded && "message" in loaded ? loaded.message : null} />
            {!loaded && <p className="panel-note">{t("loading")}</p>}
            {loaded && "error" in loaded && <p className="panel-note error">{loaded.error}</p>}
            {loaded && "files" in loaded && <FileList files={loaded.files} selected={null} onPick={setPicked} />}
        </div>
    );
}
