import { useEffect, useState } from "react";

import { t } from "@/i18n";
import type { DirectLink } from "@/sessions/directModel";
import { directStatus, ensureSession, takeOverDirect } from "@/store/store";

/** Shown instead of the composer while a direct session has no haloHive runner. */
export function DirectTakeover({ sid, link }: { sid: string; link: DirectLink }) {
    const [canForceStop, setCanForceStop] = useState(false);
    const [running, setRunning] = useState(false);
    const [forceStop, setForceStop] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        void directStatus(sid, link)
            .then((s) => {
                if (!live) return;
                setCanForceStop(s.canForceStop);
                setRunning(s.activity === "running");
            })
            .catch(() => undefined);
        return () => {
            live = false;
        };
    }, [sid, link.machineId, link.remoteSessionId]); // eslint-disable-line react-hooks/exhaustive-deps

    const take = async () => {
        setBusy(true);
        setError(null);
        try {
            await takeOverDirect(sid, link, canForceStop && forceStop);
            await ensureSession(sid).catch(() => undefined);
        } catch (e) {
            setError(e instanceof Error && e.message !== "offline" ? e.message : t("takeOverFailed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="direct-bar" data-testid="direct-bar">
            <div className="text">
                <strong>{t("directSession")}</strong>
                <span>{running ? t("directRunningHint") : t("directHint")}</span>
                {canForceStop && (
                    <label className="check">
                        <input type="checkbox" checked={forceStop} onChange={(e) => setForceStop(e.target.checked)} data-testid="force-stop" />
                        {t("directForceStop")}
                    </label>
                )}
                {error && (
                    <span className="error" role="alert">
                        {error}
                    </span>
                )}
            </div>
            <button className="btn btn-primary" disabled={busy} onClick={() => void take()} data-testid="take-over">
                {busy ? t("takingOver") : t("takeOver")}
            </button>
        </div>
    );
}
