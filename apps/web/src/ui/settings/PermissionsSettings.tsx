import { t } from "@/i18n";
import { PERMISSION_MODES, type PermissionMode } from "@/sessions/controlsModel";
import { defaultPermissionMode, withDefaultPermissionMode } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { agentName, KNOWN_AGENTS } from "../NewSessionScreen";
import { modeLabel } from "../SessionControls";
import { SelectSetting } from "../SettingControls";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

export const permissionsSearchTexts = () => [t("permissionsTitle"), t("permissionsHint"), t("defaultPermissionMode"), t("defaultPermissionModeHint"), ...KNOWN_AGENTS.map(agentName)];

export function PermissionsSettings() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    return (
        <SettingsPage title={t("permissionsTitle")} testId="settings-page-permissions">
            <SettingsSection title={t("defaultPermissionMode")} hint={t("defaultPermissionModeHint")}>
                {KNOWN_AGENTS.map((id) => (
                    <SelectSetting<PermissionMode>
                        key={id}
                        label={agentName(id)}
                        value={defaultPermissionMode(settings ?? {}, id)}
                        options={PERMISSION_MODES.map((m) => ({ value: m, label: modeLabel(m) }))}
                        disabled={!loaded}
                        onChange={(m) => void save((s) => withDefaultPermissionMode(s, id, m))}
                        testId={`settings-mode-${id}`}
                    />
                ))}
            </SettingsSection>
            <SaveError error={error} />
        </SettingsPage>
    );
}
