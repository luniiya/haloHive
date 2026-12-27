import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";

import { ApiError } from "@/api/http";
import { hiveSharingApi } from "@/api/hiveSharing";
import { t } from "@/i18n";
import { OfficeView } from "./OfficeView";
import { publicHiveLayout, publicHiveSessions, type PublicHivePayload } from "./publicHiveModel";

/** Anonymous, read-only office display. It polls instead of opening an authenticated socket. */
export function PublicHiveScreen() {
    const { token = "" } = useParams();
    const [hive, setHive] = useState<PublicHivePayload | null>(null);
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        let live = true;
        const load = () =>
            hiveSharingApi
                .open(token)
                .then((result) => live && (setHive(result.hive), setMissing(false)))
                .catch((error) => live && error instanceof ApiError && error.status === 404 && setMissing(true));
        void load();
        const timer = window.setInterval(load, 3000);
        return () => {
            live = false;
            window.clearInterval(timer);
        };
    }, [token]);

    // the same layout object between polls, so agents are not re-placed every few seconds
    const layoutJson = JSON.stringify(hive?.layout ?? null);
    const layout = useMemo(() => publicHiveLayout(JSON.parse(layoutJson)), [layoutJson]);

    if (missing || !hive)
        return (
            <main className="center-page" data-testid="public-hive-state">
                <p>{t(missing ? "officeShareGone" : "loading")}</p>
            </main>
        );
    return <OfficeView styleId={hive.styleId} layout={layout} sessions={publicHiveSessions(hive.sessions)} agents={hive.agents} publicView fill />;
}
