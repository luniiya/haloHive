import { Link, useLocation } from "react-router";

import { t } from "@/i18n";
import { OfficeView } from "@/office/OfficeView";
import { officeEnabled, officeStyleId } from "@/office/officeSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { useStore } from "@/store/store";
import { PHONE, useMediaQuery } from "./useMediaQuery";

export function EmptyMain() {
    const hasSessions = useStore((s) => Object.keys(s.sessions).length > 0);
    const { settings, error } = useAccountSettings();
    // phone home shows the session list and hides this pane: a Hive here would animate unseen (it has its own tab)
    const phone = useMediaQuery(PHONE);
    const { pathname } = useLocation();
    if (phone && pathname === "/") return null;
    if (!settings && !error) return <div className="empty-main" />;
    if (settings && officeEnabled(settings)) return <OfficeView styleId={officeStyleId(settings)} editable />;
    return (
        <div className="empty-main">
            <strong>{hasSessions ? t("pickSession") : t("noSessions")}</strong>
            <span>{hasSessions ? t("pickSessionHint") : t("noSessionsHint")}</span>
            <Link to="/new" className="btn" style={{ marginTop: 14 }}>
                {t("newSession")}
            </Link>
        </div>
    );
}
