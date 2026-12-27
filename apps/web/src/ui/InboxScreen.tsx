import { useMemo, useState } from "react";
import { Link } from "react-router";

import type { SessionRow } from "@/api/sessions";
import { locale, t, type MessageKey } from "@/i18n";
import { buildInbox, type InboxReason } from "@/sessions/inboxModel";
import { pendingRequests } from "@/sessions/permissionModel";
import { activityAt, displayPath, parseMetadata, relativeTime, sessionTitle } from "@/sessions/sessionModel";
import { setReadState, useStore } from "@/store/store";
import { IconBack } from "./icons";
import { PermissionCard } from "./PermissionCard";

const SECTION: Record<InboxReason, MessageKey> = { "needs-you": "inboxNeedsYou", failed: "inboxErrors", ready: "inboxReady" };

/** Marks every failed and finished inbox entry read; `count` is how many there are to mark. */
export function useMarkAllRead() {
    const sessions = useStore((s) => s.sessions);
    const inbox = useMemo(() => buildInbox(Object.values(sessions)), [sessions]);
    const readable = [...inbox.failed, ...inbox.ready].map((r) => r.id);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const markAll = async () => {
        setBusy(true);
        setFailed(false);
        try {
            await setReadState(readable, "read");
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };
    return { inbox, count: readable.length, busy, failed, markAll };
}

/** Every session that waits on you, failed, or finished since you last looked. */
export function InboxScreen() {
    const loaded = useStore((s) => s.sessionsLoaded);
    const { inbox, count, busy, failed, markAll } = useMarkAllRead();
    const now = Date.now();

    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column inbox">
                    <div className="page-title">
                        <h1>{t("inbox")}</h1>
                        {count > 0 && (
                            <button className="btn btn-small desktop-only" onClick={() => void markAll()} disabled={busy} data-testid="mark-all-read">
                                {t("markAllRead")}
                            </button>
                        )}
                    </div>
                    {failed && (
                        <p className="error" role="alert">
                            {t("actionFailed")}
                        </p>
                    )}

                    {loaded && inbox.count === 0 && (
                        <div className="inbox-empty" data-testid="inbox-empty">
                            <strong>{t("inboxEmpty")}</strong>
                            <span>{t("inboxEmptyHint")}</span>
                        </div>
                    )}

                    {(["needs-you", "failed", "ready"] as const).map(
                        (reason) =>
                            inbox[reason].length > 0 && (
                                <section key={reason} className="inbox-section" data-testid={`inbox-${reason}`}>
                                    <h2>{t(SECTION[reason])}</h2>
                                    {inbox[reason].map((row) => (
                                        <InboxEntry key={row.id} row={row} reason={reason} now={now} />
                                    ))}
                                </section>
                            ),
                    )}
                </div>
            </div>
        </>
    );
}

function InboxEntry({ row, reason, now }: { row: SessionRow; reason: InboxReason; now: number }) {
    const meta = useMemo(() => parseMetadata(row.metadata), [row.metadata]);
    const requests = useMemo(() => (reason === "needs-you" ? pendingRequests(row.agentState) : []), [reason, row.agentState]);
    const path = displayPath(meta);
    const detail = reason === "failed" ? row.lastRuntimeIssue?.message || t("turnFailed") : [meta.host, path].filter(Boolean).join(" · ");
    const status = reason === "needs-you" ? "needs-you" : reason === "failed" ? "failed" : "ready";

    return (
        <div className="inbox-entry">
            <Link to={`/s/${row.id}`} className="session-item" data-testid={`inbox-row-${row.id}`}>
                <span className="dot" data-status={status} />
                <span className="title">{sessionTitle(meta) || row.id.slice(0, 8)}</span>
                <span className="when">{relativeTime(activityAt(row), now, locale)}</span>
                <span className="meta">{detail}</span>
            </Link>
            {requests.length > 0 && (
                <div className="inbox-requests">
                    {requests.map((request) => (
                        <PermissionCard key={request.id + (request.occurrenceId ?? "")} sessionId={row.id} request={request} home={meta.homeDir} />
                    ))}
                </div>
            )}
        </div>
    );
}
