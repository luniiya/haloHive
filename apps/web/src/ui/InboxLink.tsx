import { useMemo } from "react";
import { NavLink } from "react-router";

import { t } from "@/i18n";
import { buildInbox } from "@/sessions/inboxModel";
import { useStore } from "@/store/store";
import { IconBell } from "./icons";

export function InboxLink() {
    const sessions = useStore((s) => s.sessions);
    const count = useMemo(() => buildInbox(Object.values(sessions)).count, [sessions]);
    const label = count > 0 ? `${t("inbox")} (${count})` : t("inbox");
    return (
        <NavLink to="/inbox" className="icon-btn badge-host" aria-label={label} title={label} data-testid="nav-inbox">
            <IconBell />
            {count > 0 && <span className="dot-badge" data-testid="inbox-count" />}
        </NavLink>
    );
}
