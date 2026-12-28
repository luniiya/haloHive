import { Fragment, useEffect, useLayoutEffect, useCallback, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import type { SessionRow } from "@/api/sessions";
import { sessionLinkTarget } from "@/sessions/sessionModel";
import { locale, t, type MessageKey } from "@/i18n";
import { infoRows, resumeCommand, sessionActions, setupQuery, withSummary, type InfoField, type SessionAction } from "@/sessions/sessionActionsModel";
import { archiveSession, deleteSession, patchMetadata, setPinned, stopSession, unarchiveSession, useStore } from "@/store/store";
import { CopyButton } from "./CopyButton";
import { Dialog } from "./Dialog";
import { FolderDialog, TagsDialog } from "./OrganizeDialogs";
import { ProjectMenuItem } from "./ProjectsList";
import { ShareDialog } from "./ShareDialog";
import { IconArchive, IconCopy, IconCheck, IconFolder, IconInfo, IconLink, IconMore, IconPencil, IconPin, IconStop, IconTag, IconTrash } from "./icons";
import { useDismiss } from "./useDismiss";
import { MENU_PANELS, type PanelId } from "./WorkspacePanel";

const ACTION_ICON: Record<SessionAction | "copyId", typeof IconMore> = {
    copyId: IconCopy,
    rename: IconPencil,
    pin: IconPin,
    unpin: IconPin,
    tags: IconTag,
    folder: IconFolder,
    info: IconInfo,
    share: IconLink,
    stop: IconStop,
    archive: IconArchive,
    unarchive: IconArchive,
    delete: IconTrash,
};

const ACTION_LABEL: Record<SessionAction | "copyId", MessageKey> = {
    copyId: "copySessionId",
    rename: "renameSession",
    pin: "pinSession",
    unpin: "unpinSession",
    tags: "sessionTags",
    folder: "moveToFolder",
    info: "sessionInfo",
    share: "shareSession",
    stop: "stopSession",
    archive: "archiveSession",
    unarchive: "unarchiveSession",
    delete: "deleteSession",
};

const FIELD_LABEL: Record<InfoField, MessageKey> = {
    sessionId: "infoSessionId",
    path: "infoPath",
    host: "infoHost",
    os: "infoOs",
    agent: "infoAgent",
    cliVersion: "infoCliVersion",
    processId: "infoProcessId",
    created: "infoCreated",
    lastActive: "infoLastActive",
};

type Open = null | "menu" | "rename" | "tags" | "folder" | "info" | "share" | "archive" | "delete";

type Context = { x: number; y: number; close: () => void };

/** Shared actions and dialogs for the header and sidebar. In a session it also opens the panels without a tab (`panels`). */
export function SessionMenu({ row, meta, title, project, className, context, panels }: { context?: Context; panels?: { current: PanelId | null; onPick: (id: PanelId | null) => void }; row: SessionRow; meta: Record<string, unknown>; title: string; project?: { machineId: string; path: string }; className?: string }) {
    const [open, setOpen] = useState<Open>(context ? "menu" : null);
    const [copied, setCopied] = useState(false);
    const { pathname } = useLocation();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();
    const pinned = useStore((s) => !!s.org?.pins.some((p) => p.sessionId === row.id));
    const wrap = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const dismissMenu = useCallback(() => {
        setOpen(null);
        context?.close();
    }, [context?.close]);
    const afterArchive = () => {
        if (!context || sessionLinkTarget(pathname, row.id) === "/") navigate("/");
    };

    useLayoutEffect(() => {
        const el = panel.current;
        if (!context || !el) return;
        el.style.left = Math.max(8, Math.min(context.x, innerWidth - el.offsetWidth - 8)) + "px";
        el.style.top = Math.max(8, Math.min(context.y, innerHeight - el.offsetHeight - 8)) + "px";
        el.focus({ preventScroll: true });
    }, [context?.x, context?.y, error]);

    useEffect(() => {
        if (!context || open !== "menu") return;
        const scroll = (e: Event) => {
            if (e.target !== panel.current) dismissMenu();
        };
        window.addEventListener("scroll", scroll, true);
        window.addEventListener("resize", dismissMenu);
        return () => {
            window.removeEventListener("scroll", scroll, true);
            window.removeEventListener("resize", dismissMenu);
        };
    }, [!!context, open, dismissMenu]);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(dismissMenu, 1000);
        return () => clearTimeout(timer);
    }, [copied, dismissMenu]);

    useDismiss(wrap, open === "menu", dismissMenu);

    const close = () => {
        if (busy) return;
        dismissMenu();
        setError(null);
    };

    const run = async (work: () => Promise<void>, after?: () => void) => {
        setBusy(true);
        setError(null);
        try {
            await work();
            dismissMenu();
            after?.();
        } catch {
            setError(t("actionFailed"));
        } finally {
            setBusy(false);
        }
    };

    const openPanel = MENU_PANELS.find((p) => p.id === panels?.current);
    const label = openPanel ? `${t("sessionActions")} · ${t(openPanel.label)}` : t("sessionActions");

    const actions: (SessionAction | "copyId")[] = context
        ? [pinned ? "unpin" : "pin", "rename", "copyId", row.archivedAt == null ? "archive" : "unarchive"]
        : sessionActions(row, pinned);

    const pick = async (a: SessionAction | "copyId") => {
        setError(null);
        if (a === "copyId") {
            setBusy(true);
            try {
                await navigator.clipboard.writeText(row.id);
                setCopied(true);
            } catch {
                setError(t("actionFailed"));
                setBusy(false);
            }
            return;
        }
        if (a === "pin" || a === "unpin") return void run(() => setPinned(row.id, a === "pin"));
        if (a === "stop") return void run(() => stopSession(row.id));
        if (a === "unarchive") return void run(() => unarchiveSession(row.id));
        // archiving a stopped session needs no warning
        if (a === "archive" && !row.active) return void run(() => archiveSession(row.id), afterArchive);
        setOpen(a);
    };

    return (
        <div className={className ? `menu-wrap ${className}` : "menu-wrap"} ref={wrap}>
            {!context && <button
                className="icon-btn"
                data-testid="session-menu"
                aria-haspopup="menu"
                aria-expanded={open === "menu"}
                data-current={openPanel ? true : undefined}
                aria-label={label}
                title={label}
                onClick={() => setOpen(open === "menu" ? null : "menu")}
            >
                <IconMore />
            </button>}
            {open === "menu" && (
                <div ref={panel} tabIndex={context ? -1 : undefined} className={context ? "menu menu-roomy sidebar-menu" : "menu menu-roomy"} role="menu"
                    onKeyDown={context ? (e) => {
                        if (e.key === "Tab") return dismissMenu();
                        if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
                        e.preventDefault();
                        const items = Array.from(e.currentTarget.querySelectorAll("button"));
                        const index = items.findIndex((item) => item === document.activeElement);
                        const next = e.key === "ArrowDown" ? index + 1 : (index < 0 ? items.length : index) - 1;
                        items[(next + items.length) % items.length]?.focus();
                    } : undefined}>
                    {panels && (
                        <>
                            {MENU_PANELS.map(({ id, label, Icon }) => {
                                const current = panels.current === id;
                                return (
                                    <button
                                        key={id}
                                        role="menuitemcheckbox"
                                        aria-checked={current}
                                        className="menu-item menu-item-icon"
                                        data-testid={`menu-${id}`}
                                        onClick={() => {
                                            dismissMenu();
                                            panels.onPick(current ? null : id);
                                        }}
                                    >
                                        <Icon size={17} />
                                        {t(label)}
                                        {current && <IconCheck size={15} />}
                                    </button>
                                );
                            })}
                            <div className="menu-divider" role="separator" />
                        </>
                    )}
                    {actions.map((a) => {
                        const done = a === "copyId" && copied;
                        const Icon = done ? IconCheck : ACTION_ICON[a];
                        return (
                            <Fragment key={a}>
                                {a === "info" && project && <ProjectMenuItem machineId={project.machineId} path={project.path} onDone={dismissMenu} />}
                                <button disabled={busy} role="menuitem" className="menu-item menu-item-icon" data-danger={a === "delete" || a === "stop"} data-testid={`action-${a}`} onClick={() => pick(a)}>
                                    <Icon size={17} />
                                    {t(done ? "copied" : ACTION_LABEL[a])}
                                </button>
                            </Fragment>
                        );
                    })}
                    {context && error && <span className="chip-error" role="alert">{error}</span>}
                </div>
            )}
            {!context && error && open !== "rename" && open !== "archive" && open !== "delete" && (
                <span className="chip-error menu-error" role="alert">
                    {error}
                </span>
            )}

            {open === "rename" && <RenameDialog title={title} busy={busy} error={error} onClose={close} onSave={(name) => run(() => patchMetadata(row.id, (m) => withSummary(m, name, Date.now())))} />}

            {open === "tags" && <TagsDialog sid={row.id} onClose={close} />}
            {open === "folder" && <FolderDialog sid={row.id} onClose={close} />}

            {open === "info" && <InfoDialog row={row} meta={meta} onClose={close} />}

            {open === "share" && <ShareDialog sid={row.id} onClose={close} />}

            {(open === "archive" || open === "delete") && (
                <Dialog title={t(open === "archive" ? "archiveSession" : "deleteSession")} onClose={close} testId={`confirm-${open}`}>
                    <p className="dialog-text">{t(open === "archive" ? "archiveRunningConfirm" : "deleteConfirm")}</p>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button className="btn" onClick={close} disabled={busy}>
                            {t("cancel")}
                        </button>
                        <button
                            className={open === "delete" ? "btn btn-danger" : "btn btn-primary"}
                            data-testid="confirm"
                            disabled={busy}
                            onClick={() => void run(() => (open === "delete" ? deleteSession(row.id) : archiveSession(row.id)), afterArchive)}
                        >
                            {t(open === "delete" ? "delete" : "archive")}
                        </button>
                    </div>
                </Dialog>
            )}
        </div>
    );
}

function RenameDialog({ title, busy, error, onClose, onSave }: { title: string; busy: boolean; error: string | null; onClose: () => void; onSave: (name: string) => void }) {
    const [name, setName] = useState(title);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        onSave(name);
    };
    return (
        <Dialog title={t("renameSession")} onClose={onClose} testId="rename-dialog">
            <form onSubmit={submit} className="dialog-form">
                <input className="input" autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)} aria-label={t("sessionName")} data-testid="rename-input" onFocus={(e) => e.target.select()} />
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

function InfoDialog({ row, meta, onClose }: { row: SessionRow; meta: Record<string, unknown>; onClose: () => void }) {
    const fmt = (at: number) => (at ? new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—");
    const setup = setupQuery(meta);
    return (
        <Dialog title={t("sessionInfo")} onClose={onClose} testId="info-dialog">
            <dl className="info-list">
                {infoRows(row, meta).map((r) => (
                    <div key={r.field} className="info-row">
                        <dt>{t(FIELD_LABEL[r.field])}</dt>
                        <dd className={r.kind === "mono" ? "mono" : undefined}>{r.kind === "time" ? fmt(Number(r.value)) : r.value}</dd>
                    </div>
                ))}
            </dl>
            <div className="info-copy">
                <code className="mono">{resumeCommand(row.id)}</code>
                <CopyButton small text={resumeCommand(row.id)} label={t("copy")} />
            </div>
            {setup && (
                <div className="info-links">
                    <Link to={`/machines/${encodeURIComponent(String(meta.machineId))}`} className="btn btn-small" onClick={onClose} data-testid="info-view-machine">
                        {t("viewMachine")}
                    </Link>
                    <Link to={`/new?${setup}`} className="btn btn-small" onClick={onClose} data-testid="info-same-setup">
                        {t("newSessionSameSetup")}
                    </Link>
                    <Link to={`/automations/new?${setup}`} className="btn btn-small" onClick={onClose} data-testid="info-automate">
                        {t("automateSetup")}
                    </Link>
                </div>
            )}
            <div className="dialog-actions">
                <CopyButton text={JSON.stringify(meta, null, 2)} label={t("copyMetadata")} />
                <button className="btn btn-primary" onClick={onClose}>
                    {t("close")}
                </button>
            </div>
        </Dialog>
    );
}
