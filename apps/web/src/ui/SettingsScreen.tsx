import { useState, type ComponentType } from "react";
import { Link } from "react-router";

import { t, type MessageKey } from "@/i18n";
import { menuGroups, type SettingsCategoryId, type SettingsGroup } from "@/sessions/settingsMenuModel";
import { useStore } from "@/store/store";
import { actionsSearchTexts } from "./ActionsSettingsScreen";
import { IconAgents, IconBack, IconBell, IconBolt, IconBrain, IconBug, IconChat, IconChevron, IconClock, IconGauge, IconHive, IconHourglass, IconKey, IconList, IconLock, IconLog, IconMachine, IconPalette, IconPlug, IconPulse, IconShield, IconTerminal, IconUser } from "./icons";
import { notificationsSearchTexts } from "./NotificationsSettingsScreen";
import { setVim, useVim } from "./useVim";
import { SwitchSetting } from "./SettingControls";
import { SearchField } from "./SearchField";
import { profilesSearchTexts } from "./ProfilesSettingsScreen";
import { accountSearchTexts } from "./settings/AccountSettings";
import { agentsSearchTexts } from "./settings/AgentsSettings";
import { appearanceSearchTexts } from "./settings/AppearanceSettings";
import { composerSearchTexts } from "./settings/ComposerSettings";
import { bugsSearchTexts } from "./settings/BugsSettings";
import { hiveSearchTexts } from "./settings/HiveSettings";
import { limitsSearchTexts } from "./settings/LimitsSettings";
import { permissionsSearchTexts } from "./settings/PermissionsSettings";
import { sessionsSearchTexts } from "./settings/SessionsSettings";
import { terminalSearchTexts } from "./settings/TerminalSettings";
import { systemStatusSearchTexts } from "./SystemStatusScreen";

const GROUP_TITLE: Record<SettingsGroup, MessageKey> = { account: "setGroupAccount", general: "setGroupGeneral", agents: "setGroupAgents", sessions: "setGroupSessions", system: "setGroupSystem" };

type Row = { title: MessageKey; hint: MessageKey; icon: ComponentType<{ size?: number }>; texts?: () => readonly string[] };
const ROWS: Partial<Record<SettingsCategoryId, Row>> = {
    account: { title: "account", hint: "accountHint", icon: IconUser, texts: accountSearchTexts },
    admin: { title: "serverAdmin", hint: "serverAdminHint", icon: IconLock },
    machines: { title: "machines", hint: "machinesHint", icon: IconMachine },
    stats: { title: "statsTitle", hint: "statsLinkHint", icon: IconHourglass },
    appearance: { title: "appearance", hint: "appearanceHint", icon: IconPalette, texts: appearanceSearchTexts },
    bugs: { title: "bugsTitle", hint: "bugsHint", icon: IconBug, texts: bugsSearchTexts },
    hive: { title: "officeTitle", hint: "officeHint", icon: IconHive, texts: hiveSearchTexts },
    agents: { title: "agentsSection", hint: "agentsHint", icon: IconAgents, texts: agentsSearchTexts },
    profiles: { title: "profilesTitle", hint: "profilesLinkHint", icon: IconKey, texts: profilesSearchTexts },
    subagents: { title: "subAgents", hint: "subAgentsHint", icon: IconList, texts: () => [t("sagGuidance"), t("sagPolicy")] },
    mcp: { title: "mcpServers", hint: "mcpServersHint", icon: IconPlug },
    actions: { title: "actionsTitle", hint: "actionsHint", icon: IconBolt, texts: actionsSearchTexts },
    memory: { title: "memoryTitle", hint: "memoryLinkHint", icon: IconBrain, texts: () => [t("memEnabled")] },
    composer: { title: "composerTitle", hint: "composerHint", icon: IconChat, texts: composerSearchTexts },
    sessions: { title: "sessions", hint: "sessionsHint", icon: IconLog, texts: sessionsSearchTexts },
    permissions: { title: "permissionsTitle", hint: "permissionsHint", icon: IconShield, texts: permissionsSearchTexts },
    limits: { title: "limitsTitle", hint: "limitsHint", icon: IconGauge, texts: limitsSearchTexts },
    terminal: { title: "terminalSection", hint: "terminalHint", icon: IconTerminal, texts: terminalSearchTexts },
    automations: { title: "automations", hint: "automationsHint", icon: IconClock },
    notifications: { title: "notifTitle", hint: "notifLinkHint", icon: IconBell, texts: notificationsSearchTexts },
    status: { title: "systemStatus", hint: "systemStatusLinkHint", icon: IconPulse, texts: systemStatusSearchTexts },
};

export function SettingsScreen() {
    const isAdmin = useStore((s) => s.auth.status === "signed-in" && !!s.auth.account.isAdmin);
    const [query, setQuery] = useState("");
    const vim = useVim();
    const showVim = t("vimMode").toLowerCase().includes(query.trim().toLowerCase());
    const groups = menuGroups(query, {
        isAdmin,
        available: (id) => !!ROWS[id],
        texts: (id) => {
            const r = ROWS[id];
            return r ? [t(r.title), t(r.hint), ...(r.texts?.() ?? [])] : [];
        },
    });

    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("settings")}</h1>
                    <SearchField value={query} onChange={setQuery} placeholder={t("searchSettings")} testId="settings-search" className="settings-search" bottom />
                    {showVim && <SwitchSetting label={t("vimMode")} hint={t("vimHint")} checked={vim} onChange={setVim} />}
                    {!showVim && groups.length === 0 && (
                        <p className="field-note" data-testid="settings-no-match">
                            {t("noMatches")}
                        </p>
                    )}
                    {groups.map(({ group, items }) => (
                        <section key={group} className="settings-section">
                            <h2>{t(GROUP_TITLE[group])}</h2>
                            <nav className="settings-menu" aria-label={t(GROUP_TITLE[group])}>
                                {items.map((c) => {
                                    const r = ROWS[c.id]!;
                                    const Icon = r.icon;
                                    return (
                                        <Link key={c.id} to={c.to} className="settings-menu-row" data-testid={`settings-cat-${c.id}`}>
                                            <span className="settings-menu-icon">
                                                <Icon size={17} />
                                            </span>
                                            <span className="text">
                                                <span className="label">{t(r.title)}</span>
                                                <span className="desc">{t(r.hint)}</span>
                                            </span>
                                            <IconChevron size={16} />
                                        </Link>
                                    );
                                })}
                            </nav>
                        </section>
                    ))}
                </div>
            </div>
        </>
    );
}
