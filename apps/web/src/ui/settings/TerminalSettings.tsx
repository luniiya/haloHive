import { t } from "@/i18n";
import { TERMINAL_HOSTS, terminalHost, tmuxSettings, withTerminalHost, withTmuxSettings, type TerminalHost } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { BlurSaveText, SelectSetting, SwitchSetting } from "../SettingControls";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

/** Terminal host names are product names; only "none" is translated. */
export const terminalHostLabel = (h: TerminalHost) => (h === "none" ? t("terminalNone") : h === "tmux" ? "tmux" : h === "zellij" ? "Zellij" : "Herdr");

export const terminalSearchTexts = () => [t("terminalSection"), t("terminalHint"), t("terminalHost"), t("terminalHostHint"), "tmux", "zellij", "herdr", t("tmuxSession"), t("tmuxIsolated")];

export function TerminalSettings() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const host = terminalHost(settings ?? {}, null);
    const tmux = tmuxSettings(settings ?? {});
    return (
        <SettingsPage title={t("terminalSection")} testId="settings-page-terminal">
            <SettingsSection>
                <SelectSetting
                    label={t("terminalHost")}
                    hint={t("terminalHostHint")}
                    value={host}
                    options={TERMINAL_HOSTS.map((h) => ({ value: h, label: terminalHostLabel(h) }))}
                    disabled={!loaded}
                    onChange={(h) => void save((s) => withTerminalHost(s, h))}
                    testId="settings-terminal-host"
                />
                {host === "tmux" && (
                    <>
                        <div className="setting">
                            <div className="text">
                                <div className="label">{t("tmuxSession")}</div>
                                <div className="desc">{t("tmuxSessionHint")}</div>
                            </div>
                            <BlurSaveText singleLine value={tmux.sessionName} placeholder="happy" label={t("tmuxSession")} maxLength={100} disabled={!loaded} onSave={(v) => void save((s) => withTmuxSettings(s, { sessionName: v }))} testId="settings-tmux-name" />
                        </div>
                        <SwitchSetting label={t("tmuxIsolated")} hint={t("tmuxIsolatedHint")} checked={tmux.isolated} disabled={!loaded} onChange={(on) => void save((s) => withTmuxSettings(s, { isolated: on }))} testId="settings-tmux-isolated" />
                        {tmux.isolated && (
                            <div className="setting">
                                <div className="text">
                                    <div className="label">TMUX_TMPDIR</div>
                                    <div className="desc">{t("tmuxTmpDirHint")}</div>
                                </div>
                                <BlurSaveText singleLine value={tmux.tmpDir} placeholder="/tmp" label="TMUX_TMPDIR" maxLength={500} disabled={!loaded} onSave={(v) => void save((s) => withTmuxSettings(s, { tmpDir: v }))} testId="settings-tmux-tmpdir" />
                            </div>
                        )}
                    </>
                )}
            </SettingsSection>
            <SaveError error={error} />
        </SettingsPage>
    );
}
