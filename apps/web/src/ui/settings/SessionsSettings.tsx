import { t, type MessageKey } from "@/i18n";
import { sessionSettings, suggestedRepliesEnabled, TITLE_UPDATE_MODES, titleUpdateMode, withSessionSetting, withSuggestedReplies, withTitleUpdateMode } from "@/sessions/settingsModel";
import { suggestedProjectsEnabled, withSuggestedProjects } from "@/sessions/projectsModel";
import { chatsShownWithSessions, withChatsShownWithSessions } from "@/sessions/chatModel";
import { useAccountSettings } from "@/store/accountSettings";
import { SelectSetting, SwitchSetting } from "../SettingControls";
import { choices } from "./ComposerSettings";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

const TITLE_LABEL: Record<(typeof TITLE_UPDATE_MODES)[number], MessageKey> = { disabled: "titlesOff", initial: "titlesInitial", ongoing: "titlesOngoing" };

export const sessionsSearchTexts = () => [
    t("sessions"),
    t("sessionsHint"),
    t("sessionTitles"),
    t("sessionTitlesHint"),
    t("suggestedReplies"),
    t("suggestedRepliesHint"),
    // search-only aliases: agents and the <options> block call suggested replies "options"
    "options",
    "quick replies",
    t("notifyParentOnRunEnd"),
    t("notifyParentOnRunEndHint"),
    t("coAuthoredBy"),
    t("coAuthoredByHint"),
    t("projects"),
    t("suggestProjectsSetting"),
    t("suggestProjectsSettingHint"),
    t("autoArchiveNote"),
    t("chatsTab"),
    t("chatsWithSessions"),
    t("chatsWithSessionsHint"),
];

export function SessionsSettings() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s0 = settings ?? {};
    const session = sessionSettings(s0);

    return (
        <SettingsPage title={t("sessions")} testId="settings-page-sessions">
            <SettingsSection title={t("sessionsAgentPrompts")}>
                <SelectSetting
                    label={t("sessionTitles")}
                    hint={t("sessionTitlesHint")}
                    value={titleUpdateMode(s0)}
                    options={choices(TITLE_UPDATE_MODES, TITLE_LABEL)}
                    disabled={!loaded}
                    onChange={(m) => void save((s) => withTitleUpdateMode(s, m))}
                    testId="settings-titles"
                />
                <SwitchSetting
                    label={t("suggestedReplies")}
                    hint={t("suggestedRepliesHint")}
                    checked={loaded && suggestedRepliesEnabled(s0)}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withSuggestedReplies(s, on))}
                    testId="settings-replies"
                />
                <SwitchSetting
                    label={t("notifyParentOnRunEnd")}
                    hint={t("notifyParentOnRunEndHint")}
                    checked={session.notifyParentOnRunEnd}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withSessionSetting(s, "notifyParentOnRunEnd", on))}
                    testId="settings-notify-parent"
                />
                <SwitchSetting
                    label={t("coAuthoredBy")}
                    hint={t("coAuthoredByHint")}
                    checked={session.coAuthoredBy}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withSessionSetting(s, "coAuthoredBy", on))}
                    testId="settings-co-author"
                />
            </SettingsSection>
            <SettingsSection title={t("projects")}>
                <SwitchSetting
                    label={t("suggestProjectsSetting")}
                    hint={t("suggestProjectsSettingHint")}
                    checked={loaded && suggestedProjectsEnabled(s0)}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withSuggestedProjects(s, on))}
                    testId="settings-suggest-projects"
                />
            </SettingsSection>
            <SettingsSection title={t("chatsTab")}>
                <SwitchSetting
                    label={t("chatsWithSessions")}
                    hint={t("chatsWithSessionsHint")}
                    checked={loaded && chatsShownWithSessions(s0)}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withChatsShownWithSessions(s, on))}
                    testId="settings-chats-with-sessions"
                />
            </SettingsSection>
            <SaveError error={error} />
        </SettingsPage>
    );
}
