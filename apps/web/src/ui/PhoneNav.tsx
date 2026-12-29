import { useEffect, useMemo } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";

import { t } from "@/i18n";
import { buildInbox } from "@/sessions/inboxModel";
import { backTarget, isRootPage } from "@/sessions/phoneNavModel";
import { loadAutomationCount, setSidebarTab, useStore, type SidebarTab } from "@/store/store";
import { useMarkAllRead } from "./InboxScreen";
import { officeEnabled } from "@/office/officeSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { IconBack, IconBell, IconBookmark, IconChat, IconChats, IconCheckAll, IconHive, IconMachinePlus, IconClock, IconMachine, IconPlus, IconSettings } from "./icons";
import { PillIndicator } from "./PillIndicator";

/** Sessions that need a look (the inbox count). */
export function useInboxCount() {
    const sessions = useStore((s) => s.sessions);
    return useMemo(() => buildInbox(Object.values(sessions)).count, [sessions]);
}

/** True once at least one automation exists; until then Automations lives only in Settings. */
export function useHasAutomations() {
    const count = useStore((s) => s.automationCount);
    useEffect(() => {
        if (count === null) void loadAutomationCount().catch(() => undefined);
    }, [count]);
    return (count ?? 0) > 0;
}

const LISTS: readonly (readonly [SidebarTab, "sessionsTab" | "chatsTab" | "projects", typeof IconChat])[] = [
    ["sessions", "sessionsTab", IconChat],
    ["chats", "chatsTab", IconChats],
    ["projects", "projects", IconBookmark],
];

/**
 * Phone bottom bar, the same on every screen but a session: the app's places in one pill (the roots of the app), a back
 * bubble on the left on pages under a place (Machines at home), and the page's main action as a bubble on the right
 * (new session at home, mark all read in the inbox, add machine in Machines).
 */
export function PhoneNav() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const home = pathname === "/";
    const root = isRootPage(pathname);
    const tab = useStore((s) => s.sidebarTab);
    const inbox = useInboxCount();
    const automations = useHasAutomations();
    const { settings } = useAccountSettings();
    const hive = !!settings && officeEnabled(settings);
    const inboxLabel = inbox > 0 ? `${t("inbox")} (${inbox})` : t("inbox");

    return (
        <div className="tab-row mobile-only phone-nav" data-home={home}>
            {home ? (
                <span className="menu-wrap">
                    <Link to="/machines" className="icon-btn" aria-label={t("machines")} title={t("machines")} data-testid="phone-nav-machines">
                        <IconMachine size={20} />
                    </Link>
                </span>
            ) : root ? (
                <span className="tab-spacer" />
            ) : (
                <Link to={backTarget(pathname)} className="tab-back" aria-label={t("back")} title={t("back")} data-testid="page-back">
                    <IconBack size={20} />
                </Link>
            )}
            <nav className="pill-tabs tab-bar" aria-label={t("navigation")}>
                <NavLink to="/inbox" className="pill-tab badge-host" aria-label={inboxLabel} data-testid="phone-nav-inbox">
                    <IconBell size={20} />
                    {inbox > 0 && <span className="dot-badge" />}
                </NavLink>
                {LISTS.map(([id, label, Icon]) => (
                    <button
                        key={id}
                        className="pill-tab"
                        aria-pressed={home && tab === id}
                        aria-label={t(label)}
                        onClick={() => {
                            setSidebarTab(id);
                            if (!home) navigate("/");
                        }}
                        data-testid={`nav-${id}`}
                    >
                        <Icon size={20} />
                    </button>
                ))}
                {hive && (
                    <NavLink to="/hive" className="pill-tab" aria-label={t("officeTitle")} data-testid="phone-nav-hive">
                        <IconHive size={20} />
                    </NavLink>
                )}
                {automations && (
                    <NavLink to="/automations" className="pill-tab" aria-label={t("automations")} data-testid="phone-nav-automations">
                        <IconClock size={20} />
                    </NavLink>
                )}
                <NavLink to="/settings" className="pill-tab" aria-label={t("settings")} data-testid="phone-nav-settings">
                    <IconSettings size={20} />
                </NavLink>
                <PillIndicator />
            </nav>
            {home && tab === "chats" ? (
                <span className="menu-wrap">
                    <Link to="/chat/new" className="icon-btn" aria-label={t("newChat")} title={t("newChat")} data-testid="phone-new-chat">
                        <IconPlus size={20} />
                    </Link>
                </span>
            ) : home ? (
                <span className="menu-wrap">
                    <Link to="/new" className="icon-btn" aria-label={t("newSession")} title={t("newSession")} data-testid="phone-new-session">
                        <IconPlus size={20} />
                    </Link>
                </span>
            ) : pathname === "/inbox" ? (
                <MarkAllReadBubble />
            ) : pathname === "/machines" ? (
                <span className="menu-wrap">
                    <Link to="/machines?add=1" className="icon-btn" aria-label={t("addMachine")} title={t("addMachine")} data-testid="phone-add-machine">
                        <IconMachinePlus size={20} />
                    </Link>
                </span>
            ) : (
                <span className="tab-spacer" />
            )}
        </div>
    );
}

/** Inbox: mark everything read, in the + bubble's spot; grayed out when nothing is left to read. */
function MarkAllReadBubble() {
    const { count, busy, failed, markAll } = useMarkAllRead();
    const label = failed ? `${t("markAllRead")} · ${t("actionFailed")}` : t("markAllRead");
    return (
        <span className="menu-wrap">
            <button className="icon-btn" aria-label={label} title={label} disabled={count === 0 || busy} onClick={() => void markAll()} data-testid="phone-mark-all-read">
                <IconCheckAll size={20} />
            </button>
        </span>
    );
}
