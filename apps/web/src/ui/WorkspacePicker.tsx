import { useCallback, useEffect, useState, type SyntheticEvent } from "react";

import { ApiError } from "@/api/http";
import { chatWorkspacesApi, type ChatWorkspace } from "@/api/chatWorkspaces";
import { t } from "@/i18n";
import { DEFAULT_WORKSPACE, workspaceSlugFromName } from "@/sessions/chatWorkspacesModel";
import { IconPlus } from "./icons";

/** The account's chat workspaces; `null` while loading. A failed load leaves an empty list (the default one still works). */
export function useChatWorkspaces() {
    const [list, setList] = useState<ChatWorkspace[] | null>(null);
    const [failed, setFailed] = useState(false);
    const reload = useCallback(async () => {
        try {
            setList(await chatWorkspacesApi.list());
            setFailed(false);
        } catch {
            setList((l) => l ?? []);
            setFailed(true);
        }
    }, []);
    useEffect(() => {
        void reload();
    }, [reload]);
    const add = (w: ChatWorkspace) => setList((l) => [...(l ?? []).filter((x) => x.slug !== w.slug), w]);
    return { list, failed, reload, add };
}

/** Workspace choices plus an inline "New workspace" that creates one and picks it. */
export function WorkspacePicker({
    workspaces,
    value,
    onPick,
    onCreated,
    disabled,
}: {
    workspaces: readonly ChatWorkspace[];
    value: string;
    onPick: (slug: string) => void;
    onCreated: (w: ChatWorkspace) => void;
    disabled?: boolean;
}) {
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // the default workspace is always offered, even before (or without) the list
    const choices = workspaces.some((w) => w.slug === DEFAULT_WORKSPACE) ? workspaces : [{ slug: DEFAULT_WORKSPACE, name: "Default" }, ...workspaces];

    const create = async (e: SyntheticEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!workspaceSlugFromName(name) || busy) return;
        setBusy(true);
        setError(null);
        try {
            const w = await chatWorkspacesApi.create(name.trim());
            onCreated(w);
            onPick(w.slug);
            setAdding(false);
            setName("");
        } catch (err) {
            setError(t(err instanceof ApiError && err.code === "exists" ? "workspaceExists" : "errGeneric"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <div className="choice-row" role="radiogroup" aria-label={t("workspace")}>
                {choices.map((w) => (
                    <button key={w.slug} type="button" role="radio" aria-checked={w.slug === value} className="choice" disabled={disabled} data-testid={`workspace-${w.slug}`} onClick={() => onPick(w.slug)}>
                        {w.name}
                    </button>
                ))}
                {!adding && (
                    <button type="button" className="choice" disabled={disabled} onClick={() => setAdding(true)} data-testid="workspace-new">
                        <IconPlus size={14} />
                        {t("newWorkspace")}
                    </button>
                )}
            </div>
            {adding && (
                // a nested <form> is not allowed, so the inline create is a plain row handled on Enter
                <div className="workspace-new-row">
                    <input
                        className="input"
                        autoFocus
                        value={name}
                        maxLength={60}
                        placeholder={t("workspaceName")}
                        aria-label={t("workspaceName")}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") void create(e);
                            if (e.key === "Escape") setAdding(false);
                        }}
                        data-testid="workspace-name"
                    />
                    <button type="button" className="btn" onClick={() => setAdding(false)}>
                        {t("cancel")}
                    </button>
                    <button type="button" className="btn btn-primary" disabled={busy || !workspaceSlugFromName(name)} onClick={(e) => void create(e)} data-testid="workspace-create">
                        {t("createWorkspace")}
                    </button>
                </div>
            )}
            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}
        </>
    );
}
