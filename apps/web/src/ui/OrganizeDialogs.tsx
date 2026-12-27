import { useMemo, useState, type FormEvent } from "react";

import { t } from "@/i18n";
import { orgIndex, parseLabels, tagLabels } from "@/sessions/organizationModel";
import { createFolder, deleteFolder, renameFolder, setSessionFolder, setSessionTagLabels, useStore } from "@/store/store";
import { Dialog } from "./Dialog";

function useSave(onClose: () => void) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = async (work: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await work();
            onClose();
        } catch {
            setError(t("actionFailed"));
            setBusy(false);
        }
    };
    return { busy, error, save };
}

/** Comma-separated tags, with the account's existing tags as one-tap toggles. */
export function TagsDialog({ sid, onClose }: { sid: string; onClose: () => void }) {
    const org = useStore((s) => s.org);
    const idx = useMemo(() => orgIndex(org), [org]);
    const [text, setText] = useState(() => tagLabels(idx, sid).join(", "));
    const { busy, error, save } = useSave(onClose);
    const current = parseLabels(text).map((l) => l.toLowerCase());

    const toggle = (label: string) => {
        const labels = parseLabels(text);
        const has = labels.some((l) => l.toLowerCase() === label.toLowerCase());
        setText((has ? labels.filter((l) => l.toLowerCase() !== label.toLowerCase()) : [...labels, label]).join(", "));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void save(() => setSessionTagLabels(sid, text));
    };

    return (
        <Dialog title={t("sessionTags")} onClose={onClose} testId="tags-dialog">
            <form className="dialog-form" onSubmit={submit}>
                <input className="input" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("tagsPlaceholder")} aria-label={t("sessionTags")} data-testid="tags-input" />
                {idx.tags.length > 0 && (
                    <div className="choice-row tag-picks">
                        {idx.tags.map((tag) => (
                            <button key={tag.id} type="button" className="choice" aria-pressed={current.includes(tag.label.toLowerCase())} onClick={() => toggle(tag.label)}>
                                {tag.label}
                            </button>
                        ))}
                    </div>
                )}
                <p className="dialog-hint">{t("tagsHint")}</p>
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={busy} data-testid="tags-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

/** Pick a folder for the session, or make a new one. */
export function FolderDialog({ sid, onClose }: { sid: string; onClose: () => void }) {
    const org = useStore((s) => s.org);
    const idx = useMemo(() => orgIndex(org), [org]);
    const [picked, setPicked] = useState<string | null>(() => idx.folderOf.get(sid) ?? null);
    const [name, setName] = useState("");
    const { busy, error, save } = useSave(onClose);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void save(async () => {
            const target = name.trim() ? await createFolder(name) : picked;
            await setSessionFolder(sid, target);
        });
    };

    return (
        <Dialog title={t("moveToFolder")} onClose={onClose} testId="folder-dialog">
            <form className="dialog-form" onSubmit={submit}>
                <div className="folder-picks" role="radiogroup" aria-label={t("moveToFolder")}>
                    {[{ id: null, name: t("noFolder") }, ...idx.folders].map((f) => (
                        <button
                            key={f.id ?? ""}
                            type="button"
                            role="radio"
                            className="choice"
                            aria-checked={!name.trim() && picked === f.id}
                            onClick={() => (setPicked(f.id), setName(""))}
                            data-testid={`folder-pick-${f.id ?? "none"}`}
                        >
                            {f.name}
                        </button>
                    ))}
                </div>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("newFolderName")} aria-label={t("newFolderName")} maxLength={80} data-testid="folder-new" />
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={busy} data-testid="folder-save">
                        {name.trim() ? t("createAndMove") : t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

/** Rename a folder, or delete it (its sessions go back to the main list). */
export function FolderEditDialog({ folder, onClose }: { folder: { id: string; name: string }; onClose: () => void }) {
    const [name, setName] = useState(folder.name);
    const { busy, error, save } = useSave(onClose);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (name.trim()) void save(() => renameFolder(folder.id, name));
    };
    return (
        <Dialog title={t("editFolder")} onClose={onClose} testId="folder-edit">
            <form className="dialog-form" onSubmit={submit}>
                <input className="input" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label={t("folderName")} data-testid="folder-name" />
                <p className="dialog-hint">{t("deleteFolderHint")}</p>
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void save(() => deleteFolder(folder.id))} data-testid="folder-delete">
                        {t("delete")}
                    </button>
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={busy || !name.trim()} data-testid="folder-rename-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
