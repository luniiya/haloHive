import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "@/api/http";
import { chatWorkspacesApi, type ChatWorkspace, type ChatWorkspaceFile } from "@/api/chatWorkspaces";
import { t } from "@/i18n";
import { DEFAULT_WORKSPACE, noteDescription, orderWorkspaceFiles } from "@/sessions/chatWorkspacesModel";
import { Dialog } from "./Dialog";
import { IconBack, IconFile } from "./icons";
import { useChatWorkspaces, WorkspacePicker } from "./WorkspacePicker";

type Draft = { path: string; text: string; baseHash: string; conflict: boolean };

/** Chat workspaces: pick one, read and edit its instructions and memory notes. Edits sync to every machine. */
export function ChatWorkspacesScreen() {
    const navigate = useNavigate();
    const slug = useParams().slug ?? DEFAULT_WORKSPACE;
    const workspaces = useChatWorkspaces();
    const [files, setFiles] = useState<ChatWorkspaceFile[] | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const current: ChatWorkspace | undefined = workspaces.list?.find((w) => w.slug === slug);

    const load = useCallback(async () => {
        try {
            const res = await chatWorkspacesApi.files(slug);
            setFiles(orderWorkspaceFiles(res.files));
            setLoadFailed(false);
            return res.files;
        } catch {
            setFiles([]);
            setLoadFailed(true);
            return null;
        }
    }, [slug]);

    useEffect(() => {
        setFiles(null);
        setDraft(null);
        setError(null);
        void load();
    }, [load]);

    const open = (f: ChatWorkspaceFile) => {
        setError(null);
        setDraft({ path: f.path, text: f.content, baseHash: f.hash, conflict: false });
    };

    const save = async () => {
        if (!draft || busy) return;
        setBusy(true);
        setError(null);
        try {
            const res = await chatWorkspacesApi.write(slug, [{ path: draft.path, content: draft.text, baseHash: draft.baseHash }]);
            const hash = res.files[0]?.hash ?? draft.baseHash;
            setFiles((list) => (list ?? []).map((f) => (f.path === draft.path ? { ...f, content: draft.text, hash } : f)));
            setDraft(null);
        } catch (err) {
            if (err instanceof ApiError && err.code === "conflict") {
                // keep the owner's text, guard the next save with the version that is there now
                const fresh = await load();
                const now = fresh?.find((f) => f.path === draft.path);
                setDraft({ ...draft, baseHash: now?.hash ?? draft.baseHash, conflict: true });
            } else {
                setError(t("errGeneric"));
            }
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        setBusy(true);
        try {
            await chatWorkspacesApi.remove(slug);
            await workspaces.reload();
            navigate("/chat/workspaces");
        } catch {
            setError(t("errGeneric"));
        } finally {
            setBusy(false);
            setConfirmDelete(false);
        }
    };

    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column chat-workspaces" data-testid="chat-workspaces">
                    <h1>{t("workspacesTitle")}</h1>
                    <p className="field-note">{t("workspacesHint")}</p>

                    <div className="field">
                        <span>{t("workspace")}</span>
                        <WorkspacePicker
                            workspaces={workspaces.list ?? []}
                            value={slug}
                            onPick={(s) => navigate(s === DEFAULT_WORKSPACE ? "/chat/workspaces" : `/chat/workspaces/${s}`)}
                            onCreated={workspaces.add}
                            disabled={busy}
                        />
                    </div>

                    {draft ? (
                        <div className="settings-section workspace-editor">
                            <h2 className="mono-input">{draft.path}</h2>
                            {draft.conflict && (
                                <p className="error" role="alert" data-testid="file-conflict">
                                    {t("fileChangedElsewhere")}
                                </p>
                            )}
                            <textarea
                                className="input textarea mono-input"
                                rows={18}
                                spellCheck={false}
                                value={draft.text}
                                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                                aria-label={draft.path}
                                data-testid="file-editor"
                            />
                            {error && (
                                <p className="error" role="alert">
                                    {error}
                                </p>
                            )}
                            <div className="dialog-actions">
                                <button type="button" className="btn" disabled={busy} onClick={() => setDraft(null)}>
                                    {t("cancel")}
                                </button>
                                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()} data-testid="file-save">
                                    {t("save")}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="settings-section">
                            <h2>{t("workspaceFiles")}</h2>
                            {files === null && <p className="field-note">{t("loading")}</p>}
                            {loadFailed && <p className="error">{t("errGeneric")}</p>}
                            {files?.map((f) => (
                                <button key={f.path} type="button" className="setting setting-link" onClick={() => open(f)} data-testid={`file-${f.path}`}>
                                    <IconFile size={16} />
                                    <span className="text">
                                        <span className="label mono-input">{f.path}</span>
                                        {noteDescription(f.content) && <span className="desc">{noteDescription(f.content)}</span>}
                                    </span>
                                </button>
                            ))}
                            {files && files.length > 0 && <p className="field-note">{t("pickFileHint")}</p>}
                            {error && (
                                <p className="error" role="alert">
                                    {error}
                                </p>
                            )}
                        </div>
                    )}

                    {slug !== DEFAULT_WORKSPACE && current && !draft && (
                        <div className="settings-section">
                            <div className="form-actions">
                                <button type="button" className="btn btn-small btn-danger" onClick={() => setConfirmDelete(true)} data-testid="workspace-delete">
                                    {t("deleteWorkspace")}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {confirmDelete && current && (
                <Dialog title={`${t("deleteWorkspace")}: ${current.name}`} onClose={() => setConfirmDelete(false)} testId="workspace-delete-dialog">
                    <p className="dialog-hint">{t("deleteWorkspaceHint")}</p>
                    <div className="dialog-actions">
                        <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                            {t("cancel")}
                        </button>
                        <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove()} data-testid="workspace-delete-confirm">
                            {t("delete")}
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );
}
