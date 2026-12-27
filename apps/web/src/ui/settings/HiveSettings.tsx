import { useEffect, useState } from "react";
import { Link } from "react-router";

import { hiveSharingApi, type PublicHiveShare } from "@/api/hiveSharing";
import { t } from "@/i18n";
import { OfficePacksDialog } from "@/office/OfficePacksDialog";
import { officeEnabled, officeLayout, officeStyleId, withOfficeEnabled, withOfficeStyle } from "@/office/officeSettingsModel";
import { publicHiveUrl } from "@/office/publicHiveModel";
import { officeFor, packName, useOfficePacks } from "@/office/packs";
import { useAccountSettings } from "@/store/accountSettings";
import { SelectSetting, SwitchSetting } from "../SettingControls";
import { HiveShareCard } from "./HiveShareCard";
import { SettingsPage, SettingsSection } from "./SettingsPage";

export const hiveSearchTexts = () => [t("officeTitle"), t("officeHint"), t("officeShow"), t("officeShowHint"), t("officeStyle"), t("officePacks"), t("officePacksHint"), t("officeLayout"), t("officeLayoutHint"), t("officeShare"), t("officeShareHint")];

/** The Hive: turn the pixel office on or off, pick its look, lay it out, share it. */
export function HiveSettings() {
    const { settings, save } = useAccountSettings();
    const loaded = settings !== null;
    const s0 = settings ?? {};
    const packs = useOfficePacks();
    const office = officeFor(officeStyleId(s0));
    const [managing, setManaging] = useState(false);
    const pickStyle = (id: string) => void save((s) => withOfficeStyle(s, id));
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
                        value={office.id}
                        options={packs.map((p) => ({ value: p.id, label: packName(p) }))}
                        onChange={pickStyle}
                        testId="settings-office-style"
                    />
                    <div className="setting">
                        <div className="text">
                            <div className="label">{t("officePacks")}</div>
                            <div className="desc">{t("officePacksHint")}</div>
                        </div>
                        <button type="button" className="btn" onClick={() => setManaging(true)} data-testid="settings-office-packs">
                            {t("officePacksManage")}
                        </button>
                    </div>
                    {managing && <OfficePacksDialog layout={officeLayout(s0, office.defaultLayout)} styleId={office.id} onStyle={pickStyle} onClose={() => setManaging(false)} />}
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
