import { useEffect, useRef, useState } from "react";

import { locale, t } from "@/i18n";
import { commitBody, splitCommitDiff, type ChangeRow, type CommitFile } from "@/sessions/workspaceModel";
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

type Source = { machineId: string; root: string; onClose: () => void };

export function CommitDialog({ machineId, root, commit, onClose }: Source & { commit: LogEntry }) {
    const loaded = useCommit(machineId, root, commit.sha);
    return <DiffDialog commit={commit} loaded={loaded} onClose={onClose} />;
}

export function ChangesDialog({ machineId, root, rows, initial, onClose }: Source & { rows: ChangeRow[]; initial: string }) {
    return <DiffDialog working={{ machineId, root, rows, initial }} onClose={onClose} />;
}

function WorkingDiff({ machineId, root, path, binary }: Pick<Source, "machineId" | "root"> & { path: string; binary: boolean }) {
    const [result, setResult] = useState<{ text: string | null; error: string | null }>({ text: null, error: null });
    useEffect(() => {
        let live = true;
        sessionRpc<{ diff?: string }>(machineId, "scm.diff.file", { cwd: root, path, area: "both" })
            .then((r) => live && setResult({ text: r.diff ?? "", error: null }))
            .catch((e) => live && setResult({ text: null, error: errText(e) }));
        return () => {
            live = false;
        };
    }, [machineId, root, path]);
    return <DiffView {...result} binary={binary || !!result.text?.includes("\nBinary files ")} />;
}

type Review =
    | { commit: LogEntry; loaded: Loaded; working?: never }
    | {
          working: Pick<Source, "machineId" | "root"> & { rows: ChangeRow[]; initial: string };
          commit?: never;
          loaded?: never;
      };

function DiffDialog({ commit, loaded, working, onClose }: Review & { onClose: () => void }) {
    const [picked, setPicked] = useState(working?.initial);
    const [showDiff, setShowDiff] = useState(!!working);
    const [copied, setCopied] = useState(false);
    const patch = loaded && "files" in loaded ? loaded : null;
    const files: (CommitFile | ChangeRow)[] = working?.rows ?? patch?.files ?? [];
    const file = files.find((f) => f.path === picked) ?? files[0];
    const list = useRef<HTMLDivElement>(null);
    useEffect(() => {
        list.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
    }, [file, showDiff]);
    const body = commitBody(patch?.message ?? "");
    const totals = files.reduce((sum, f) => ({ added: sum.added + f.added, removed: sum.removed + f.removed }), { added: 0, removed: 0 });
    const pick = (path: string) => {
        setPicked(path);
        setShowDiff(true);
    };
    const onKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
        if (!file || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        const index = files.indexOf(file) + (e.key === "ArrowDown" ? 1 : -1);
        const next = files[index];
        if (!next) return;
        setPicked(next.path);
        const button = e.currentTarget.querySelectorAll<HTMLButtonElement>(".commit-files button")[index];
        button?.focus({ preventScroll: true });
    };
    return (
        <Dialog title={commit?.subject || t("gitChanges")} onClose={onClose} className="commit-dialog" closeButton testId="commit-dialog" onKeyDown={onKeyDown}>
            <div className="commit-meta">
                <div className="commit-byline">
                    {commit && (
                        <>
                            <button
                                className="mono sha"
                                title={t("copy")}
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(commit.sha);
                                        setCopied(true);
                                    } catch {
                                        window.prompt(t("copy"), commit.sha);
                                    }
                                }}
                            >
                                {copied ? t("copied") : commit.shortSha}
                            </button>
                            <span>{commit.authorName}</span>
                            <time>{new Date(commit.timestamp * (commit.timestamp < 1e12 ? 1000 : 1)).toLocaleString(locale)}</time>
                        </>
                    )}
                    {(patch || working) && (
                        <span className="git-total">
                            {t("filesChanged").replace("{n}", String(files.length))} <b className="add">+{totals.added}</b>{" "}
                            <b className="del">−{totals.removed}</b>
                        </span>
                    )}
                </div>
                {body && (
                    <details>
                        <summary>{t("details")}</summary>
                        <p className="commit-body">{body}</p>
                    </details>
                )}
            </div>
            {loaded && "error" in loaded ? (
                <p className="panel-note error">{loaded.error}</p>
            ) : !file ? (
                <p className="panel-note">{t(loaded ? "noDiff" : "loading")}</p>
            ) : (
                <div className="commit-split" data-diff={showDiff}>
                    <div className="commit-files" ref={list}>
                        <ul className="change-list" data-testid="commit-files">
                            {files.map((f) => (
                                <li key={f.path}>
                                    <ChangeItem row={f} selected={f === file} onClick={() => pick(f.path)} />
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="commit-diff" key={file.path}>
                        <div className="commit-diff-path mono">
                            <button className="icon-btn" aria-label={t("back")} onClick={() => setShowDiff(false)}>
                                <IconBack size={16} />
                            </button>
                            {file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
                        </div>
                        {"diff" in file ? (
                            <DiffView text={file.diff} binary={file.binary} error={null} />
                        ) : (
                            working && <WorkingDiff machineId={working.machineId} root={working.root} path={file.path} binary={file.binary} />
                        )}
                    </div>
                </div>
            )}
        </Dialog>
    );
}
