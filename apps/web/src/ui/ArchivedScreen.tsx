import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { sessionsApi } from "@/api/sessions";
import { locale, t } from "@/i18n";
import { appendPage, archiveView, initialArchive, removeArchived } from "@/sessions/archivedListModel";
import { relativeTime, sessionLinkTarget } from "@/sessions/sessionModel";
import { unarchiveSession } from "@/store/store";
import { AgentMark, agentMarkId } from "./AgentMark";
import { IconArchive, IconBack, IconChevron, IconUnarchive } from "./icons";
import { agentName } from "./NewSessionScreen";
import { SearchField } from "./SearchField";
import { Select } from "./Select";
import { useNow } from "./Shell";

export function ArchivedScreen() {
    const [archive, setArchive] = useState(initialArchive);
    const [query, setQuery] = useState("");
    const [agent, setAgent] = useState("");
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [restoreError, setRestoreError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const sentinel = useRef<HTMLDivElement>(null);
    const pending = useRef(false);
    const now = useNow(60_000);
    const { cursor, rows } = archive;
    const { groups, agents, count, status } = useMemo(
        () => archiveView(archive, now, query, agent, loading), [archive, now, query, agent, loading],
    );

    const load = useCallback(async () => {
        if (pending.current || cursor === null) return;
        pending.current = true;
        setLoading(true);
        setFailed(false);
        try {
            const page = await sessionsApi.archived(cursor);
            setArchive((current) => appendPage(current, page));
        } catch {
            setFailed(true);
        } finally {
            pending.current = false;
            setLoading(false);
        }
    }, [cursor]);

    useEffect(() => {
        if (failed || loading || cursor === null) return;
        if (cursor === undefined) return void load();
        if (!sentinel.current || typeof IntersectionObserver === "undefined") return;
        // Reobserve after each page so short or filtered pages keep filling the viewport.
        let active = true;
        const observer = new IntersectionObserver((entries) => {
            if (active && entries.some((entry) => entry.isIntersecting)) void load();
        }, { root: scroller.current, rootMargin: "0px 0px 320px" });
        observer.observe(sentinel.current);
        return () => {
            active = false;
            observer.disconnect();
        };
    }, [cursor, failed, loading, load]);

    const restore = async (id: string) => {
        setBusy(id);
        setRestoreError(null);
        try {
            await unarchiveSession(id);
            setArchive((current) => removeArchived(current, id));
        } catch {
            setRestoreError(id);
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
            <div className="page archive-page" ref={scroller}>
                <div className="column">
                    <h1><IconArchive size={22} />{t("archived")}
                        {cursor !== undefined && <span>{rows.length}{cursor && "+"}</span>}
                    </h1>
                    <div className="archive-tools">
                        <SearchField value={query} onChange={setQuery} placeholder={t("searchSessions")} />
                        <Select
                            aria-label={t("agent")}
                            value={agent}
                            options={[{ value: "", label: t("archiveAgents") }, ...agents.map((id) => ({ value: id, label: agentName(id), icon: <AgentMark agent={agentMarkId(id)} size={14} /> }))]}
                            onChange={setAgent}
                            testId="archive-agent"
                        />
                    </div>
                    <div data-testid="archived-list">
                        {(Object.keys(groups) as Array<keyof typeof groups>).map((key) => groups[key].length > 0 && (
                            <section key={key}>
                                <h2>{t(key)}<span>{groups[key].length}</span></h2>
                                {groups[key].map(({ id, title, subtitle, at, agent }) => (
                                    <div key={id} className="archived-row">
                                        <Link to={sessionLinkTarget("/archived", id)} data-testid={`row-${id}`} title={t("agentOpen")}>
                                            <span className="archive-mark" title={agentName(agent)}>
                                                <AgentMark agent={agentMarkId(agent)} size={19} />
                                            </span>
                                            <span className="archive-copy">
                                                <strong>{title}</strong>
                                                <small>{subtitle}</small>
                                            </span>
                                            <time dateTime={new Date(at).toISOString()}>{relativeTime(at, now, locale)}</time>
                                            <IconChevron size={17} />
                                        </Link>
                                        <button className="icon-btn" disabled={busy !== null} onClick={() => void restore(id)}
                                            title={t("unarchiveSession")} aria-label={`${t("unarchiveSession")} · ${title}`}
                                            data-testid={`unarchive-${id}`}>
                                            {busy === id ? "…" : <IconUnarchive size={18} />}
                                        </button>
                                        {restoreError === id && <span role="alert" className="error">{t("errGeneric")}</span>}
                                    </div>
                                ))}
                            </section>
                        ))}
                    </div>
                    <div ref={sentinel} className="archive-tail" role="status">
                        {failed ? (
                            <><span className="error">{t("errGeneric")}</span>
                                <button className="btn btn-small" onClick={load}>{t("retry")}</button></>
                        ) : status === "loading" ? <span className="archive-loading">{t("loading")}</span>
                            : status === "more" ? <button className="btn btn-small" onClick={load}>{t("loadMore")}</button>
                            : status === "empty" ? (
                                <div className="inbox-empty">
                                    <strong>{t("noArchived")}</strong>
                                    <span>{t("noArchivedHint")}</span>
                                </div>
                            ) : count ? t("archiveEnd") : t("noMatches")}
                    </div>
                </div>
            </div>
        </>
    );
}
