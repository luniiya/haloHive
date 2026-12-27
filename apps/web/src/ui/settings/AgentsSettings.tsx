import { Link } from "react-router";

import { t } from "@/i18n";
import { backendEnabled } from "@/sessions/providerSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { AgentMark, agentMarkId } from "../AgentMark";
import { IconChevron } from "../icons";
import { agentName, KNOWN_AGENTS } from "../NewSessionScreen";
import { SettingsPage, SettingsSection } from "./SettingsPage";

export const agentsSearchTexts = () => [t("agentsSection"), t("agentsHint"), t("agentEnabled"), t("cliSource"), ...KNOWN_AGENTS.map(agentName)];

export function AgentsSettings() {
    const { settings } = useAccountSettings();
    return (
        <SettingsPage title={t("agentsSection")} hint={t("agentsHint")} testId="settings-page-agents">
            <SettingsSection>
                <nav className="settings-menu" aria-label={t("agentsSection")}>
                    {KNOWN_AGENTS.map((id) => (
                        <Link key={id} to={`/settings/agent/${id}`} className="settings-menu-row" data-testid={`settings-agent-${id}`}>
                            <span className="settings-menu-icon">
                                <AgentMark agent={agentMarkId(id)} size={17} />
                            </span>
                            <span className="text">
                                <span className="label">{agentName(id)}</span>
                                <span className="desc">{t(backendEnabled(settings ?? {}, id) ? "optOn" : "optOff")}</span>
                            </span>
                            <IconChevron size={16} />
                        </Link>
                    ))}
                </nav>
            </SettingsSection>
        </SettingsPage>
    );
}
