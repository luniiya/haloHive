import type { ReactNode } from "react";
import { Link } from "react-router";

import { t } from "@/i18n";
import { IconBack } from "../icons";

/** One settings category page: back to the menu, a title, an optional intro line, then its sections. */
export function SettingsPage({ title, hint, testId, children }: { title: string; hint?: string; testId?: string; children: ReactNode }) {
    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings" data-testid={testId}>
                    <h1>{title}</h1>
                    {hint && <p className="dialog-hint">{hint}</p>}
                    {children}
                </div>
            </div>
        </>
    );
}

/** A titled group of rows on a settings page. */
export function SettingsSection({ title, hint, children }: { title?: string; hint?: string; children: ReactNode }) {
    return (
        <section className="settings-section">
            {title && <h2>{title}</h2>}
            {children}
            {hint && <p className="field-note">{hint}</p>}
        </section>
    );
}

export function SaveError({ error }: { error: unknown }) {
    if (!error) return null;
    return (
        <p className="error" role="alert">
            {t("errGeneric")}
        </p>
    );
}
