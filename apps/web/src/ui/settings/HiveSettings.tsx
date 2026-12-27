import { useEffect, useState } from "react";
import { Link } from "react-router";

import { hiveSharingApi, type PublicHiveShare } from "@/api/hiveSharing";
import { t } from "@/i18n";
import { OFFICE_STYLE_LABEL } from "@/office/editBarModel";
import { officeEnabled, officeStyleId, withOfficeEnabled, withOfficeStyle } from "@/office/officeSettingsModel";
import { publicHiveUrl } from "@/office/publicHiveModel";
import { OFFICE_STYLES } from "@/office/styles";
import { useAccountSettings } from "@/store/accountSettings";
import { SelectSetting, SwitchSetting } from "../SettingControls";
import { HiveShareCard } from "./HiveShareCard";
import { SettingsPage, SettingsSection } from "./SettingsPage";

export const hiveSearchTexts = () => [t("officeTitle"), t("officeHint"), t("officeShow"), t("officeShowHint"), t("officeStyle"), t("officeLayout"), t("officeLayoutHint"), t("officeShare"), t("officeShareHint")];

/** The Hive: turn the pixel office on or off, pick its look, lay it out, share it. */
export function HiveSettings() {
    const { settings, save } = useAccountSettings();
    const loaded = settings !== null;
    const s0 = settings ?? {};
    const on = loaded && officeEnabled(s0);
    // undefined until the server answered, so the switch cannot replace a link it does not know about
    const [share, setShare] = useState<PublicHiveShare | null | undefined>(undefined);
    const [sharing, setSharing] = useState(false);
    const [shareFailed, setShareFailed] = useState(false);
    useEffect(() => {
        let live = true;
        void hiveSharingApi
            .get()
            .then((result) => live && setShare(result.publicHiveShare))
            .catch(() => live && setShareFailed(true));
        return () => void (live = false);
    }, []);
    // creating again replaces the link, and the old one stops working
    const changeShare = async (next: boolean) => {
        setSharing(true);
        setShareFailed(false);
        try {
            if (next) setShare((await hiveSharingApi.create()).publicHiveShare);
            else {
                await hiveSharingApi.remove();
                setShare(null);
            }
        } catch {
            setShareFailed(true);
        } finally {
            setSharing(false);
        }
    };
    return (
        <SettingsPage title={t("officeTitle")} testId="settings-page-hive">
            <SettingsSection>
                <SwitchSetting label={t("officeShow")} hint={t("officeShowHint")} checked={on} disabled={!loaded} onChange={(v) => void save((s) => withOfficeEnabled(s, v))} testId="settings-office" />
            </SettingsSection>
            {on && (
                <SettingsSection>
                    <SelectSetting
                        label={t("officeStyle")}
                        value={officeStyleId(s0) ?? OFFICE_STYLES[0]!.id}
                        options={OFFICE_STYLES.map((st) => ({ value: st.id, label: t(OFFICE_STYLE_LABEL[st.id] ?? "officeStylePastel") }))}
                        onChange={(id) => void save((s) => withOfficeStyle(s, id))}
                        testId="settings-office-style"
                    />
                    <div className="setting">
                        <div className="text">
                            <div className="label">{t("officeLayout")}</div>
                            <div className="desc">{t("officeLayoutHint")}</div>
                        </div>
                        <Link to="/hive?edit=1" className="btn" data-testid="settings-office-edit">
                            {t("officeEdit")}
                        </Link>
                    </div>
                    <HiveShareCard
                        shared={share === undefined ? undefined : !!share}
                        url={share?.token ? publicHiveUrl(window.location.origin, share.token) : null}
                        busy={sharing}
                        onShare={(next) => void changeShare(next)}
                        onReplace={() => void changeShare(true)}
                    />
                    {shareFailed && (
                        <p className="error" role="alert">
                            {t("officeShareFailed")}
                        </p>
                    )}
                </SettingsSection>
            )}
        </SettingsPage>
    );
}
