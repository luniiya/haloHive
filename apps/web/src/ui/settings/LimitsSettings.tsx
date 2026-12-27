import { t, type MessageKey } from "@/i18n";
import { CUSTOM_RESUME_PROMPT_MAX, RESUME_PROMPT_MODES, USAGE_LIMIT_MODES, usageLimitSettings, withUsageLimitSettings } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { BlurSaveText, SelectSetting } from "../SettingControls";
import { choices } from "./ComposerSettings";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

const USAGE_LABEL: Record<(typeof USAGE_LIMIT_MODES)[number], MessageKey> = { ask: "usageLimitAsk", auto_wait: "usageLimitWait" };
const RESUME_LABEL: Record<(typeof RESUME_PROMPT_MODES)[number], MessageKey> = { standard: "resumePromptStandard", off: "resumePromptOff", custom: "resumePromptCustom" };

export const limitsSearchTexts = () => [t("limitsTitle"), t("limitsHint"), t("usageLimit"), t("usageLimitHint"), t("resumePrompt"), t("resumePromptHint"), ...USAGE_LIMIT_MODES.map((m) => t(USAGE_LABEL[m]))];

export function LimitsSettings() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const usage = usageLimitSettings(settings ?? {});
    return (
        <SettingsPage title={t("limitsTitle")} testId="settings-page-limits">
            <SettingsSection title={t("limitsRecovery")}>
                <SelectSetting
                    label={t("usageLimit")}
                    hint={t("usageLimitHint")}
                    value={usage.mode}
                    options={choices(USAGE_LIMIT_MODES, USAGE_LABEL)}
                    disabled={!loaded}
                    onChange={(mode) => void save((s) => withUsageLimitSettings(s, { mode }))}
                    testId="settings-usage-limit"
                />
                <SelectSetting
                    label={t("resumePrompt")}
                    hint={t("resumePromptHint")}
                    value={usage.resumePromptMode}
                    options={choices(RESUME_PROMPT_MODES, RESUME_LABEL)}
                    disabled={!loaded}
                    onChange={(resumePromptMode) => void save((s) => withUsageLimitSettings(s, { resumePromptMode }))}
                    testId="settings-resume-prompt"
                >
                    {usage.resumePromptMode === "custom" && (
                        <BlurSaveText
                            value={usage.customResumePrompt}
                            placeholder={t("resumePromptPlaceholder")}
                            maxLength={CUSTOM_RESUME_PROMPT_MAX}
                            onSave={(customResumePrompt) => void save((s) => withUsageLimitSettings(s, { customResumePrompt }))}
                            testId="settings-resume-prompt-text"
                        />
                    )}
                </SelectSetting>
            </SettingsSection>
            <SaveError error={error} />
        </SettingsPage>
    );
}
