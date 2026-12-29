import { Route, Routes, useLocation } from "react-router";

import { useStore } from "./store/store";
import { AuthScreen } from "./ui/AuthScreen";
import { DevicePage } from "./ui/DevicePage";
import { EmptyMain } from "./ui/EmptyMain";
import { SessionScreen } from "./ui/SessionScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { AccountSettings } from "./ui/settings/AccountSettings";
import { AgentsSettings } from "./ui/settings/AgentsSettings";
import { AppearanceSettings } from "./ui/settings/AppearanceSettings";
import { HiveSettings } from "./ui/settings/HiveSettings";
import { ComposerSettings } from "./ui/settings/ComposerSettings";
import { LimitsSettings } from "./ui/settings/LimitsSettings";
import { PermissionsSettings } from "./ui/settings/PermissionsSettings";
import { SessionsSettings } from "./ui/settings/SessionsSettings";
import { TerminalSettings } from "./ui/settings/TerminalSettings";
import { NewSessionScreen } from "./ui/NewSessionScreen";
import { NewChatScreen } from "./ui/NewChatScreen";
import { ChatWorkspacesScreen } from "./ui/ChatWorkspacesScreen";
import { InboxScreen } from "./ui/InboxScreen";
import { MachineScreen, MachinesScreen } from "./ui/MachinesScreen";
import { AdminScreen } from "./ui/AdminScreen";
import { AgentSettingsScreen } from "./ui/AgentSettingsScreen";
import { McpSettingsScreen } from "./ui/McpSettingsScreen";
import { ActionsSettingsScreen } from "./ui/ActionsSettingsScreen";
import { MemorySettingsScreen } from "./ui/MemorySettingsScreen";
import { NotificationsSettingsScreen } from "./ui/NotificationsSettingsScreen";
import { ProfilesSettingsScreen } from "./ui/ProfilesSettingsScreen";
import { SystemStatusScreen } from "./ui/SystemStatusScreen";
import { SubAgentSettingsScreen } from "./ui/SubAgentSettingsScreen";
import { ArchivedScreen } from "./ui/ArchivedScreen";
import { DirectScreen } from "./ui/DirectScreen";
import { AutomationEditScreen, AutomationScreen, AutomationsScreen } from "./ui/AutomationsScreen";
import { SharedSessionScreen } from "./ui/SharedSessionScreen";
import { Shell } from "./ui/Shell";
import { BugsSettings } from "./ui/settings/BugsSettings";
import { StatsScreen } from "./stats/StatsScreen";
import { HiveScreen } from "./office/OfficeScreen";
import { PublicHiveScreen } from "./office/PublicHiveScreen";

export function App() {
    const auth = useStore((s) => s.auth);
    const { pathname } = useLocation();
    // public links work signed out
    if (pathname.startsWith("/share/"))
        return (
            <Routes>
                <Route path="/share/:token" element={<SharedSessionScreen />} />
            </Routes>
        );
    if (pathname.startsWith("/hive/"))
        return (
            <Routes>
                <Route path="/hive/:token" element={<PublicHiveScreen />} />
            </Routes>
        );
    if (auth.status === "loading") return null;
    if (auth.status === "signed-out") return <AuthScreen setup={auth.setup} />;
    return (
        <Routes>
            <Route path="/device" element={<DevicePage />} />
            <Route element={<Shell />}>
                <Route index element={<EmptyMain />} />
                <Route path="/hive" element={<HiveScreen />} />
                <Route path="/s/:id" element={<SessionScreen />} />
                <Route path="/settings" element={<SettingsScreen />} />
                <Route path="/settings/admin" element={<AdminScreen />} />
                <Route path="/settings/account" element={<AccountSettings />} />
                <Route path="/settings/appearance" element={<AppearanceSettings />} />
                <Route path="/settings/hive" element={<HiveSettings />} />
                <Route path="/settings/bugs" element={<BugsSettings />} />
                <Route path="/settings/agents" element={<AgentsSettings />} />
                <Route path="/settings/composer" element={<ComposerSettings />} />
                <Route path="/settings/sessions" element={<SessionsSettings />} />
                <Route path="/settings/permissions" element={<PermissionsSettings />} />
                <Route path="/settings/limits" element={<LimitsSettings />} />
                <Route path="/settings/terminal" element={<TerminalSettings />} />
                <Route path="/settings/agent/:id" element={<AgentSettingsScreen />} />
                <Route path="/settings/subagents" element={<SubAgentSettingsScreen />} />
                <Route path="/settings/mcp" element={<McpSettingsScreen />} />
                <Route path="/settings/actions" element={<ActionsSettingsScreen />} />
                <Route path="/settings/memory" element={<MemorySettingsScreen />} />
                <Route path="/settings/notifications" element={<NotificationsSettingsScreen />} />
                <Route path="/settings/profiles" element={<ProfilesSettingsScreen />} />
                <Route path="/settings/status" element={<SystemStatusScreen />} />
                <Route path="/new" element={<NewSessionScreen />} />
                <Route path="/chat/new" element={<NewChatScreen />} />
                <Route path="/chat/workspaces" element={<ChatWorkspacesScreen />} />
                <Route path="/chat/workspaces/:slug" element={<ChatWorkspacesScreen />} />
                <Route path="/inbox" element={<InboxScreen />} />
                <Route path="/stats" element={<StatsScreen />} />
                <Route path="/machines" element={<MachinesScreen />} />
                <Route path="/machines/:id" element={<MachineScreen />} />
                <Route path="/automations" element={<AutomationsScreen />} />
                <Route path="/archived" element={<ArchivedScreen />} />
                <Route path="/direct" element={<DirectScreen />} />
                <Route path="/automations/new" element={<AutomationEditScreen />} />
                <Route path="/automations/:id" element={<AutomationScreen />} />
                <Route path="/automations/:id/edit" element={<AutomationEditScreen />} />
                <Route path="*" element={<EmptyMain />} />
            </Route>
        </Routes>
    );
}
