import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";

import { sessionsApi, type SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { unarchiveSession } from "@/store/store";
import { IconBack } from "./icons";
import { SessionLink, useNow } from "./Shell";

/** Archived sessions, newest first, with unarchive. */
export function ArchivedScreen() {
    const [rows, setRows] = useState<SessionRow[] | null>(null);
    const [cursor, setCursor] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const now = useNow(60_000);

    const load = useCallback(async (after?: string) => {
        try {
            const page = await sessionsApi.archived(after);
            setRows((r) => [...(after ? (r ?? []) : []), ...page.sessions]);
            setCursor(page.hasNext && page.nextCursor ? page.nextCursor : null);
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, []);
    useEffect(() => void load(), [load]);

    const restore = async (id: string) => {
        setBusy(id);
        try {
            await unarchiveSession(id);
            setRows((r) => r?.filter((x) => x.id !== id) ?? null);
        } catch {
            setFailed(true);
        } finally {
            setBusy(null);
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
                <div className="column machine">
                    <div className="page-title">
                        <h1>{t("archived")}</h1>
                    </div>
                    {failed && <p className="error">{t("errGeneric")}</p>}
                    {rows === null && !failed && <p className="field-note">{t("loading")}</p>}
                    {rows?.length === 0 && (
                        <div className="inbox-empty">
                            <strong>{t("noArchived")}</strong>
                            <span>{t("noArchivedHint")}</span>
                        </div>
                    )}
                    {rows && rows.length > 0 && (
                        <section className="machine-section archived-list" data-testid="archived-list">
                            {rows.map((r) => (
                                <div key={r.id} className="archived-row">
                                    <SessionLink row={r} now={now} />
                                    <button className="btn btn-small" disabled={busy === r.id} onClick={() => void restore(r.id)} data-testid={`unarchive-${r.id}`}>
                                        {t("unarchiveSession")}
                                    </button>
                                </div>
                            ))}
                            {cursor && (
                                <button className="btn" onClick={() => void load(cursor)}>
                                    {t("loadMore")}
                                </button>
                            )}
                        </section>
                    )}
                </div>
            </div>
        </>
    );
}
