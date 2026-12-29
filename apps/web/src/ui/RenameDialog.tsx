import { useState, type FormEvent } from "react";
import { t } from "@/i18n";
import { chatEmoji, isChatPath, withChatIcon } from "@/sessions/chatModel";
import { withSummary } from "@/sessions/sessionActionsModel";
import type { SessionMetadata } from "@/sessions/sessionModel";
import { patchMetadata } from "@/store/store";
import { ChatIcon } from "./ChatIcon";
import { Dialog } from "./Dialog";

export function RenameDialog({ sid, meta, title, onClose }: { sid: string; meta: SessionMetadata; title: string; onClose: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(false);
    const [icon, setIcon] = useState(chatEmoji(meta.chatIcon));
    const chat = isChatPath(meta.path);
    const [name, setName] = useState(title);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            await patchMetadata(sid, (m) => {
                const updated = name === title ? m : withSummary(m, name, Date.now());
                return chat && icon !== chatEmoji(meta.chatIcon) ? withChatIcon(updated, icon) : updated;
            });
            onClose();
        } catch {
            setError(t("actionFailed"));
            setBusy(false);
        }
    };
    return (
        <Dialog title={t("renameSession")} onClose={onClose} testId="rename-dialog">
            <form onSubmit={submit} className="dialog-form">
                <div className="rename-line">
                    {chat && (
                        <button className="btn" type="button" aria-expanded={editing} title={t("editIcon")} aria-label={t("editIcon")} onClick={() => setEditing(!editing)}>
                            <ChatIcon icon={icon} size={18} />
                        </button>
                    )}
                    <input className="input" autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)} aria-label={t("sessionName")} data-testid="rename-input" onFocus={(e) => e.target.select()} />
                </div>
                {editing && (
                    <div className="choice-row">
                        {["💡", "🚀", "🌿", "⭐", "📚", "🎨", "🐝", "💻", "🎵", "☕", "🌙", "❤️"].map((emoji) => (
                            <button key={emoji} type="button" className="choice" aria-pressed={icon === emoji} onClick={() => setIcon(emoji)}>{emoji}</button>
                        ))}
                        <div className="rename-line">
                            <input className="input" aria-label={t("customEmoji")} placeholder={t("customEmoji")} value={icon}
                                onFocus={(e) => e.target.select()} onChange={(e) => setIcon(chatEmoji(e.target.value))} />
                            <button type="button" className="btn" onClick={() => setIcon("")}>{t("resetIcon")}</button>
                        </div>
                    </div>
                )}
                <p className="dialog-hint">{t("renameHint")}</p>
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={busy} data-testid="rename-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
