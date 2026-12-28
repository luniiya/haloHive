import { useState } from "react";
import { t } from "@/i18n";
import { usageSignals } from "@/sessions/usagePaceModel";
import { useStore } from "@/store/store";
import { IconClose, IconGauge } from "./icons";

function Notice({ urgent = false }: { urgent?: boolean }) {
    const [dismissed, setDismissed] = useState(false);
    if (dismissed) return null;
    const label = t(urgent ? "usageAtLimit" : "usageWeeklySpare");
    return (
        <div className="usage-notice" title={label}>
            <span role={urgent ? "alert" : "note"} aria-label={label}>
                {urgent ? <b aria-hidden>!</b> : <IconGauge size={16} />}
                <span>{label}</span>
            </span>
            <button type="button" aria-label={`${t("dismiss")} · ${label}`} onClick={() => setDismissed(true)}>
                <IconClose size={14} />
            </button>
        </div>
    );
}

export function UsageSignals({ now }: { now: number }) {
    const tiles = useStore((s) => s.subscriptions);
    const sessions = useStore((s) => s.sessions);
    const { exhausted, underused7d, limits } = usageSignals(tiles ?? [], Object.values(sessions), now);
    return (
        <>
            {exhausted && <Notice urgent key={JSON.stringify(limits.sort())} />}
            {underused7d && <Notice />}
        </>
    );
}
