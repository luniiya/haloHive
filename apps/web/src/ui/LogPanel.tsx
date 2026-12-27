import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { t } from "@/i18n";
import { LOG_TAIL_MAX_BYTES, logTailText } from "@/sessions/workspaceModel";
import { sessionRpc } from "@/store/store";
import { CopyButton } from "./CopyButton";
import { IconRetry } from "./icons";

const errText = (e: unknown) => (e instanceof Error && e.message && e.message !== "offline" ? e.message : t("sessionUnreachable"));

/** The end of the agent's session log, read from its machine. */
export function LogPanel({ machineId, logPath }: { machineId: string | null; logPath: string | null }) {
    const [log, setLog] = useState<{ path: string; text: string; truncated: boolean } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const view = useRef<HTMLPreElement>(null);

    const load = useCallback(async () => {
        if (!machineId || !logPath) return;
        setLoading(true);
        try {
            const r = await sessionRpc<{ path?: string; tail?: string; truncated?: boolean }>(machineId, "session.log.tail", { path: logPath, maxBytes: LOG_TAIL_MAX_BYTES });
            setLog({ path: r.path || logPath, text: logTailText(r.tail ?? "", r.truncated === true), truncated: r.truncated === true });
            setError(null);
        } catch (e) {
            setError(errText(e));
        } finally {
            setLoading(false);
        }
    }, [machineId, logPath]);

    useEffect(() => void load(), [load]);
    // the newest lines are what you came for
    useLayoutEffect(() => {
        const el = view.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [log]);

    if (!machineId || !logPath) return <p className="panel-note">{t("logUnavailable")}</p>;

    return (
        <div className="panel-body log-panel">
            <div className="log-head">
                <span className="mono log-path" title={log?.path ?? logPath}>
                    {/* LRM: keeps the leading "/" in place inside the rtl box that ellipsizes the start */}
                    {"\u200E" + (log?.path ?? logPath)}
                </span>
                <button className="icon-btn icon-btn-small" disabled={loading} onClick={() => void load()} aria-label={t("refresh")} title={t("refresh")} data-testid="log-refresh">
                    <IconRetry size={15} />
                </button>
                {log && <CopyButton small text={log.text} label={t("copy")} />}
            </div>
            {error && <p className="panel-note error">{error}</p>}
            {!log && !error && <p className="panel-note">{t("loading")}</p>}
            {log && log.truncated && <p className="field-note">{t("logTruncated")}</p>}
            {log &&
                (log.text ? (
                    <pre className="code-view log-view" ref={view} data-testid="log-text">
                        {log.text}
                    </pre>
                ) : (
                    <p className="panel-note">{t("logEmpty")}</p>
                ))}
        </div>
    );
}
