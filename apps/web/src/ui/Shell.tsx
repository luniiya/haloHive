import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { locale, t } from "@/i18n";
import type { SessionRow } from "@/api/sessions";
import { groupSessions, matchesQuery, orgIndex, railSessions, tagLabels } from "@/sessions/organizationModel";
import { type SessionMetadata, displayPath, parseMetadata, sessionLinkTarget, sessionStatus, sessionTitle, activityAt, relativeTime } from "@/sessions/sessionModel";
import { archiveSession, setSidebarTab, useStore } from "@/store/store";
import { staleSessions } from "@/sessions/autoArchiveModel";
import { splitByRunning } from "@/sessions/projectsModel";
import { chatsShownWithSessions, isChatPath, splitChats } from "@/sessions/chatModel";
import { useAccountSettings } from "@/store/accountSettings";
import { ProjectsList, StoppedFold } from "./ProjectsList";
import { AgentMark, agentMarkId } from "./AgentMark";
import { Logotype, LogoMark } from "./Brand";
import { IconArchive, IconBell, IconBookmark, IconBrain, IconCaret, IconChat, IconChats, IconClock, IconFolder, IconHourglass, IconMachine, IconMore, IconPlus, IconSettings, IconSidebar } from "./icons";
import { FolderEditDialog } from "./OrganizeDialogs";
import { PillIndicator } from "./PillIndicator";
import { SidebarLink } from "./SidebarLink";
import { VimNav } from "./VimNav";
import { useVim } from "./useVim";
import { SearchField } from "./SearchField";
import { SubscriptionUsage } from "./SubscriptionUsage";
import { PhoneNav, useHasAutomations, useInboxCount } from "./PhoneNav";
import { hasPageNav } from "@/sessions/phoneNavModel";
import { useKeyboardOpen } from "./useKeyboardOpen";
import { useRouteMotion } from "./useRouteMotion";
import { inboxReason } from "@/sessions/inboxModel";
import { NARROW, sidebarCollapsed } from "@/sessions/sidebarModel";
import { PHONE, useMediaQuery } from "./useMediaQuery";

const COLLAPSE_KEY = "halohive.sidebarCollapsed";

export function useNow(intervalMs: number) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(id);
    }, [intervalMs]);
    return now;
}

export function Shell() {
    const vim = useVim();
    const { pathname } = useLocation();
    const [saved, setSaved] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
    // a small window collapses the sidebar by itself; opening it there lasts until the window is wide again
    const narrow = useMediaQuery(NARROW);
    const [openedWhileNarrow, setOpenedWhileNarrow] = useState(false);
    useEffect(() => setOpenedWhileNarrow(false), [narrow]);
    const phone = useMediaQuery(PHONE);
    const collapsed = sidebarCollapsed(saved, narrow, openedWhileNarrow, phone);
    const toggle = () => {
        if (narrow) return setOpenedWhileNarrow((o) => !o);
        localStorage.setItem(COLLAPSE_KEY, saved ? "0" : "1");
        setSaved(!saved);
    };

    const shell = useRef<HTMLDivElement>(null);
    useRouteMotion(shell, pathname);
    useKeyboardOpen();
    const automations = useHasAutomations();

    return (
        <div className="shell" data-detail={pathname !== "/"} ref={shell}>
            {vim && <VimNav phone={phone} revealSidebar={() => { if (collapsed) toggle(); }} />}
            <aside className="sidebar" data-collapsed={collapsed}>
                <div className="sidebar-head">
                    <Link to="/" aria-label="haloHive" className="sidebar-logo">
                        {collapsed ? <LogoMark /> : <Logotype />}
                    </Link>
                    {!collapsed && (
                        <nav className="sidebar-actions" aria-label={t("navigation")}>
                            <InboxLink />
                            <NavLink to="/settings" className="icon-btn" aria-label={t("settings")} title={t("settings")} data-testid="nav-settings">
                                <IconSettings />
                            </NavLink>
                            <NavLink to="/stats" className="icon-btn" aria-label={t("statsTitle")} title={t("statsTitle")} data-testid="nav-stats">
                                <IconHourglass />
                            </NavLink>
                            <NavLink to="/machines" className="icon-btn" aria-label={t("machines")} title={t("machines")} data-testid="nav-machines">
                                <IconMachine />
                            </NavLink>
                            {automations && (
                            <NavLink to="/automations" className="icon-btn" aria-label={t("automations")} title={t("automations")} data-testid="nav-automations">
                                <IconClock />
                            </NavLink>
                            )}
                        </nav>
                    )}
                    {phone && <SubscriptionUsage place="head" />}
                </div>
                <SessionList collapsed={collapsed} />
                {!phone && <SidebarFoot collapsed={collapsed} onToggle={toggle} />}
            </aside>
            <section className="main">
                <Outlet />
            </section>
            {/* phone: one bar for all the app's places, kept mounted so its highlight slides between them */}
            {(pathname === "/" || hasPageNav(pathname)) && <PhoneNav />}
        </div>
    );
}

const FOLDERS_KEY = "halohive.closedFolders";

/** Archives stopped sessions idle for 25 h, on load and every 10 minutes while the app is open. */
function useAutoArchive() {
    const sessions = useStore((s) => s.sessions);
    const loaded = useStore((s) => s.sessionsLoaded);
    const org = useStore((s) => s.org);
    const now = useNow(10 * 60_000);
    const [tried] = useState(() => new Set<string>());
    useEffect(() => {
        // pins must be known first: pinned sessions are never archived
        if (!loaded || org === null) return;
        const stale = staleSessions(Object.values(sessions), orgIndex(org).pinned, now).filter((r) => !tried.has(r.id));
        void (async () => {
            for (const r of stale) {
                tried.add(r.id);
                await archiveSession(r.id).catch(() => undefined);
            }
        })();
    }, [loaded, org, sessions, now, tried]);
}

function SessionList({ collapsed }: { collapsed: boolean }) {
    const sessions = useStore((s) => s.sessions);
    const loaded = useStore((s) => s.sessionsLoaded);
    const connected = useStore((s) => s.connected);
    const org = useStore((s) => s.org);
    const idx = useMemo(() => orgIndex(org), [org]);
    const [query, setQuery] = useState("");
    const tab = useStore((s) => s.sidebarTab);
    const { settings } = useAccountSettings();
    const withChats = !!settings && chatsShownWithSessions(settings);
    const allRows = useMemo(() => Object.values(sessions), [sessions]);
    const split = useMemo(() => splitChats(allRows), [allRows]);
    // the Chat tab lists chats only; Sessions and Projects are for coding work (chats too, if the owner asked)
    const chats = tab === "chats";
    const pool = chats ? split.chats : withChats ? allRows : split.coding;
    const groups = useMemo(() => {
        const g = groupSessions(pool, idx, query);
        // a chat list has no empty folder groups
        return chats ? { ...g, folders: g.folders.filter((f) => f.rows.length > 0) } : g;
    }, [pool, idx, query, chats]);
    const [closed, setClosed] = useState<string[]>(() => {
        try {
            return JSON.parse(localStorage.getItem(FOLDERS_KEY) ?? "[]") as string[];
        } catch {
            return [];
        }
    });
    const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
    const pickTab = setSidebarTab;
    useAutoArchive();
    const rest = useMemo(() => splitByRunning(groups.rest), [groups.rest]);
    const now = useNow(30_000);
    const searching = query.trim().length > 0;
    const total = groups.pinned.length + groups.rest.length + groups.folders.reduce((n, g) => n + g.rows.length, 0);

    const toggleFolder = (id: string) =>
        setClosed((c) => {
            const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
            localStorage.setItem(FOLDERS_KEY, JSON.stringify(next));
            return next;
        });

    // collapsed, only the session icons are left (and the auto-archive above keeps running)
    if (collapsed) return <SessionRail pins={idx.pinned} rows={railSessions(groupSessions(pool, idx))} />;

    const item = (row: SessionRow) => <SessionLink key={row.id} row={row} now={now} pinned={idx.pinned.has(row.id)} tags={tagLabels(idx, row.id)} />;

    return (
        <>
            <div className="sidebar-section sidebar-switch">
                <div className="pill-tabs sidebar-tabs" role="tablist">
                    {(
                        [
                            ["sessions", "sessionsTab", IconChat],
                            ["chats", "chatsTab", IconChats],
                            ["projects", "projects", IconBookmark],
                        ] as const
                    ).map(([id, label, Icon]) => (
                        <button key={id} role="tab" className="pill-tab" aria-selected={tab === id} aria-label={t(label)} title={t(label)} onClick={() => pickTab(id)} data-testid={`tab-${id}`}>
                            <Icon size={20} />
                            <span className="tab-label">{t(label)}</span>
                        </button>
                    ))}
                    <PillIndicator />
                </div>
                {chats ? (
                    <NavLink to="/chat/new" className="icon-btn icon-btn-small" aria-label={t("newChat")} title={t("newChat")} data-testid="new-chat">
                        <IconPlus size={16} />
                    </NavLink>
                ) : (
                    <NavLink to="/new" className="icon-btn icon-btn-small" aria-label={t("newSession")} title={t("newSession")} data-testid="new-session">
                        <IconPlus size={16} />
                    </NavLink>
                )}
            </div>
            {loaded && !connected && <div className="conn-banner">{t("reconnecting")}</div>}
            {tab === "projects" ? (
                <nav className="session-list">
                    <ProjectsList sessions={pool} item={item} query={query} rowMatches={(r) => matchesQuery(r, idx, query)} />
                </nav>
            ) : (
            <nav className="session-list">
                {chats && (
                    <NavLink to="/chat/workspaces" className="nav-item workspaces-link" data-testid="nav-chat-workspaces">
                        <IconBrain size={16} />
                        <span>{t("workspacesTitle")}</span>
                    </NavLink>
                )}
                {loaded && pool.length === 0 && (
                    <div className="sidebar-empty" data-testid={chats ? "chats-empty" : "sessions-empty"}>
                        <strong>{t(chats ? "noChats" : "noSessions")}</strong>
                        {t(chats ? "noChatsHint" : "noSessionsHint")}
                    </div>
                )}
                {loaded && searching && total === 0 && <div className="sidebar-empty">{t("noMatches")}</div>}
                {groups.pinned.length > 0 && (
                    <div className="list-group" data-testid="group-pinned">
                        <div className="list-group-head">{t("pinned")}</div>
                        {groups.pinned.map(item)}
                    </div>
                )}
                {groups.folders.map(({ folder, rows }) => {
                    const open = searching || !closed.includes(folder.id);
                    return (
                        <div className="list-group" key={folder.id} data-testid={`group-${folder.id}`}>
                            <div className="list-group-head folder-head">
                                <button className="folder-toggle" aria-expanded={open} onClick={() => toggleFolder(folder.id)}>
                                    <IconCaret className="caret" />
                                    <IconFolder size={14} />
                                    <span className="name">{folder.name}</span>
                                    <span className="count">{rows.length}</span>
                                </button>
                                <button className="icon-btn icon-btn-small folder-edit" aria-label={t("editFolder")} title={t("editFolder")} onClick={() => setEditing(folder)}>
                                    <IconMore size={15} />
                                </button>
                            </div>
                            {open && rows.map(item)}
                        </div>
                    );
                })}
                {(groups.pinned.length > 0 || groups.folders.length > 0) && groups.rest.length > 0 && <div className="list-group-head">{t("allSessions")}</div>}
                {rest.running.map(item)}
                <StoppedFold rows={rest.stopped} item={item} open={searching} testId="stopped-toggle" />
                {loaded && !searching && (
                    <NavLink to="/archived" className="nav-item archived-link" data-testid="nav-archived">
                        <IconArchive size={16} />
                        <span>{t("archived")}</span>
                    </NavLink>
                )}
            </nav>
            )}
            <SearchField value={query} onChange={setQuery} placeholder={t(tab === "projects" ? "searchProjects" : chats ? "searchChats" : "searchSessions")} testId="session-search" className="sidebar-search-bottom" />
            {editing && <FolderEditDialog folder={editing} onClose={() => setEditing(null)} />}
        </>
    );
}

function SessionMark({ meta, size }: { meta: SessionMetadata; size: number }) {
    const flavor = agentMarkId(meta.flavor);
    if (!isChatPath(meta.path)) return <AgentMark agent={flavor} size={size} />;

    const agent = flavor ?? agentMarkId(meta.agentId) ?? agentMarkId(meta.agent) ?? agentMarkId(meta.harness);
    return agent ? <AgentMark agent={agent} size={size} /> : <IconChat size={size} />;
}

export function SessionLink({ row, now, tags = [], pinned }: { pinned?: boolean; row: SessionRow; now: number; tags?: string[] }) {
    const meta = parseMetadata(row.metadata);
    const status = sessionStatus(row);
    const { pathname } = useLocation();
    // clicking the open session again closes it, back to the main view
    const to = sessionLinkTarget(pathname, row.id);
    const path = isChatPath(meta.path) ? meta.chatWorkspace : displayPath(meta);
    const link = {
        to, "aria-current": to === "/" ? "page" as const : undefined,
        className: "session-item", "data-unread": unread(row), "data-testid": `row-${row.id}`,
    };
    const content = (
        <>
            <span className="session-mark" data-status={dotStatus(row, status)} title={statusLabel(status)}>
                <SessionMark meta={meta} size={15} />
            </span>
            <span className="title">{sessionTitle(meta) || row.id.slice(0, 8)}</span>
            <span className="when">{relativeTime(activityAt(row), now, locale)}</span>
            <span className="meta">
                {[meta.host, path].filter(Boolean).join(" · ")}
                {tags.map((tag) => (
                    <span key={tag} className="row-tag">
                        {tag}
                    </span>
                ))}
            </span>
        </>
    );
    return pinned === undefined ? <Link {...link}>{content}</Link> :
        <SidebarLink {...link} row={row} pinned={pinned}>{content}</SidebarLink>;
}

/** The collapsed sidebar: one icon per session, hovering names it. */
export function SessionRail({ rows, pins }: { pins: Set<string>; rows: readonly SessionRow[] }) {
    const { pathname } = useLocation();
    // drawn over the page: the sidebar clips whatever sticks out of it
    const [tip, setTip] = useState<{ id: string; top: number; left: number } | null>(null);
    const tipped = tip && rows.find((r) => r.id === tip.id);
    const show = (id: string, el: HTMLElement) => {
        const box = el.getBoundingClientRect();
        setTip({ id, top: box.top + box.height / 2, left: box.right + 12 });
    };
    return (
        <nav className="sidebar-rail" aria-label={t("sessionsTab")} onScroll={() => setTip(null)}>
            {rows.map((row) => {
                const meta = parseMetadata(row.metadata);
                const status = sessionStatus(row);
                const to = sessionLinkTarget(pathname, row.id);
                return (
                    <SidebarLink rail row={row} pinned={pins.has(row.id)}
                        key={row.id}
                        to={to}
                        className="rail-item"
                        aria-current={to === "/" ? "page" : undefined}
                        aria-label={sessionTitle(meta) || row.id.slice(0, 8)}
                        data-unread={unread(row)}
                        data-testid={`rail-${row.id}`}
                        onMouseEnter={(e) => show(row.id, e.currentTarget)}
                        onMouseLeave={() => setTip(null)}
                        onFocus={(e) => show(row.id, e.currentTarget)}
                        onBlur={() => setTip(null)}
                    >
                        <span className="session-mark" data-status={dotStatus(row, status)}>
                            <SessionMark meta={meta} size={18} />
                        </span>
                    </SidebarLink>
                );
            })}
            {tipped &&
                createPortal(
                    <div className="rail-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>
                        <strong>{sessionTitle(parseMetadata(tipped.metadata)) || tipped.id.slice(0, 8)}</strong>
                        <span>{[parseMetadata(tipped.metadata).host, isChatPath(parseMetadata(tipped.metadata).path) ? "" : displayPath(parseMetadata(tipped.metadata))].filter(Boolean).join(" · ")}</span>
                    </div>,
                    document.body,
                )}
        </nav>
    );
}

const unread = (row: Parameters<typeof inboxReason>[0]) => {
    const r = inboxReason(row);
    return r === "ready" || r === "failed";
};
const dotStatus = (row: Parameters<typeof inboxReason>[0], status: ReturnType<typeof sessionStatus>) => {
    const r = inboxReason(row);
    return r === "failed" ? "failed" : r === "ready" && status === "offline" ? "ready" : status;
};

/** Bell in the sidebar head; a dot means something waits for you. */
function InboxLink() {
    const count = useInboxCount();
    const label = count > 0 ? `${t("inbox")} (${count})` : t("inbox");
    return (
        <NavLink to="/inbox" className="icon-btn badge-host" aria-label={label} title={label} data-testid="nav-inbox">
            <IconBell />
            {count > 0 && <span className="dot-badge" data-testid="inbox-count" />}
        </NavLink>
    );
}

export function statusLabel(status: ReturnType<typeof sessionStatus>) {
    return status === "needs-you" ? t("statusNeedsYou") : status === "working" ? t("statusWorking") : status === "online" ? t("statusOnline") : t("statusOffline");
}

function SidebarFoot({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
    const toggleLabel = collapsed ? t("expandSidebar") : t("collapseSidebar");
    return (
        <div className="sidebar-foot">
            <SubscriptionUsage collapsed={collapsed} />
            <button className="usage-well sidebar-toggle desktop-only" onClick={onToggle} aria-label={toggleLabel} title={toggleLabel} data-testid="sidebar-toggle">
                <IconSidebar />
            </button>
        </div>
    );
}
