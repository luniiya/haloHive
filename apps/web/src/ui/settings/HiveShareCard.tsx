import { useId, useState } from "react";

import { t } from "@/i18n";
import { Dialog } from "../Dialog";
import { LinkField } from "../LinkField";

/** The public Hive link: its switch, the link to copy, and replacing it (asked first). */
export function HiveShareCard({ shared, url, busy, onShare, onReplace }: { shared: boolean | undefined; url: string | null; busy: boolean; onShare: (next: boolean) => void; onReplace: () => void }) {
    const id = useId();
    const [asking, setAsking] = useState(false);
    return (
        <div className="setting setting-stack">
            <div className="share-head">
                <div className="text">
                    <div className="label" id={id}>
                        {t("officeShare")}
                    </div>
                    <div className="desc">{t("officeShareHint")}</div>
                </div>
                <button type="button" className="toggle" role="switch" aria-checked={!!shared} aria-labelledby={id} disabled={busy || shared === undefined} onClick={() => onShare(!shared)} data-testid="settings-office-share" />
            </div>
            {shared && (
                <>
                    {url ? <LinkField url={url} label={t("officeShare")} testId="settings-office-share-url" /> : <p className="field-note">{t("officeShareOldHint")}</p>}
                    <button type="button" className="share-replace" disabled={busy} onClick={() => setAsking(true)} data-testid="settings-office-share-replace">
                        {t("officeShareReplace")}
                    </button>
                </>
            )}
            {asking && (
                <Dialog title={t("replaceLinkAsk")} onClose={() => setAsking(false)} testId="share-replace-dialog">
                    <p className="dialog-text">{t("replaceLinkHint")}</p>
                    <div className="dialog-actions">
                        <button type="button" className="btn" onClick={() => setAsking(false)}>
                            {t("cancel")}
                        </button>
                        <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => {
                                setAsking(false);
                                onReplace();
                            }}
                            data-testid="share-replace-confirm"
                        >
                            {t("officeShareReplace")}
                        </button>
                    </div>
                </Dialog>
            )}
        </div>
    );
}
