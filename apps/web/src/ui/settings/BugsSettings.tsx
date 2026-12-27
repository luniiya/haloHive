import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";

import { bugsApi } from "@/api/bugs";
import { locale, t } from "@/i18n";
import { parseBugs, withDone, type Bug } from "@/sessions/bugsModel";
import { relativeTime } from "@/sessions/sessionModel";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

export const bugsSearchTexts = () => [t("bugsTitle"), t("bugsHint")];

/** The bugs agents reported: read them, tick them off. */
export function BugsSettings() {
    const [bugs, setBugs] = useState<Bug[] | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(
        () =>
            bugsApi
                .list()
                .then((r) => setBugs(parseBugs(r.items)))
                .catch(setError),
        [],
    );
    useEffect(() => void load(), [load]);

    const mark = async (bug: Bug, done: boolean) => {
        setBusy(true);
        setError(null);
        try {
            await bugsApi.save(withDone(bug, done));
        } catch (e) {
            setError(e);
        }
        await load();
        setBusy(false);
    };

    const row = (bug: Bug) => (
        <div className="setting bug" key={bug.key} data-done={bug.done} data-testid={`bug-${bug.key}`}>
            <div className="text">
                <div className="label">{bug.title}</div>
                {bug.description && <div className="desc bug-text">{bug.description}</div>}
                <div className="desc">
                    {[bug.host, bug.directory, relativeTime(bug.createdAt, Date.now(), locale)].filter(Boolean).join(" · ")}
                    {bug.sessionId && (
                        <>
                            {" · "}
                            <Link to={`/s/${bug.sessionId}`}>{t("bugsSession")}</Link>
                        </>
                    )}
                </div>
            </div>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => void mark(bug, !bug.done)}>
                {t(bug.done ? "bugsReopen" : "bugsDone")}
            </button>
        </div>
    );

    const open = bugs?.filter((b) => !b.done) ?? [];
    const done = bugs?.filter((b) => b.done) ?? [];
    return (
        <SettingsPage title={t("bugsTitle")} hint={t("bugsHint")} testId="settings-page-bugs">
            <SaveError error={error} />
            {bugs && (
                <SettingsSection>
                    {open.length === 0 && <p className="field-note">{t("bugsEmpty")}</p>}
                    {open.map(row)}
                </SettingsSection>
            )}
            {done.length > 0 && <SettingsSection title={t("bugsFixed")}>{done.map(row)}</SettingsSection>}
        </SettingsPage>
    );
}
