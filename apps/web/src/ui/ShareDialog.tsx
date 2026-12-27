import { useEffect, useState, type FormEvent } from "react";

import { sharingApi } from "@/api/sharing";
import { locale, t, type MessageKey } from "@/i18n";
import { createShareRequest, EXPIRY_CHOICES, newShareToken, shareState, shareUrl, usesText, type ExpiryDays, type PublicShare } from "@/sessions/sharingModel";
import { Dialog } from "./Dialog";
import { LinkField } from "./LinkField";

const EXPIRY_LABEL: Record<ExpiryDays, MessageKey> = { 0: "expiryNever", 1: "expiry1", 7: "expiry7", 30: "expiry30" };
const STATE_LABEL = { live: "shareLive", expired: "shareExpired", "used-up": "shareUsedUp" } as const;
const day = (ms: number) => new Date(ms).toLocaleDateString(locale, { dateStyle: "medium" });

/** Read-only public link to a session: create, copy, replace, turn off. */
export function ShareDialog({ sid, onClose }: { sid: string; onClose: () => void }) {
    const [share, setShare] = useState<PublicShare | null | undefined>(undefined);
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        sharingApi
            .get(sid)
            .then((r) => live && setShare(r.publicShare))
            .catch(() => live && (setShare(null), setError(t("actionFailed"))));
        return () => {
            live = false;
        };
    }, [sid]);

    const work = async (fn: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
        } catch {
            setError(t("actionFailed"));
        } finally {
            setBusy(false);
        }
    };

    const create = (opts: { days: ExpiryDays; maxUses: number | null; consent: boolean }) =>
        work(async () => {
            const token = newShareToken();
            const r = await sharingApi.create(sid, createShareRequest({ token, ...opts, now: Date.now() }));
            setShare({ ...r.publicShare, token });
            setEditing(false);
        });

    const turnOff = () =>
        work(async () => {
            await sharingApi.remove(sid);
            setShare(null);
        });

    const showForm = share === null || editing;
    return (
        <Dialog title={t("shareSession")} onClose={() => !busy && onClose()} testId="share-dialog">
            <p className="dialog-text">{t("shareIntro")}</p>
            {share === undefined && <p className="dialog-hint">{t("loading")}</p>}

            {share && !editing && (
                <div className="share-current" data-testid="share-current">
                    {share.token && (
                        <LinkField url={shareUrl(location.origin, share.token)} label={t("shareSession")} testId="share-url" />
                    )}
                    {!share.token && <p className="dialog-hint">{t("officeShareOldHint")}</p>}
                    <p className="share-state" data-state={shareState(share, Date.now())} data-testid="share-state">
                        {t(STATE_LABEL[shareState(share, Date.now())])}
                    </p>
                    <dl className="kv">
                        <dt>{t("shareOpens")}</dt>
                        <dd data-testid="share-uses">{usesText(share)}</dd>
                        <dt>{t("shareExpires")}</dt>
                        <dd>{share.expiresAt ? day(share.expiresAt) : t("expiryNever")}</dd>
                        {share.isConsentRequired && (
                            <>
                                <dt>{t("shareLogging")}</dt>
                                <dd>{t("shareLoggingOn")}</dd>
                            </>
                        )}
                    </dl>
                </div>
            )}

            {showForm && share !== undefined && <ShareForm busy={busy} replacing={!!share} onCancel={share ? () => setEditing(false) : onClose} onCreate={(o) => void create(o)} />}

            {error && <p className="dialog-error">{error}</p>}

            {share && !editing && (
                <div className="dialog-actions">
                    <button className="btn btn-danger" disabled={busy} onClick={() => void turnOff()} data-testid="share-off">
                        {t("turnOffLink")}
                    </button>
                    <span className="spacer" />
                    <button className="btn" disabled={busy} onClick={() => setEditing(true)} data-testid="share-replace">
                        {t("replaceLink")}
                    </button>
                    <button className="btn btn-primary" disabled={busy} onClick={onClose}>
                        {t("close")}
                    </button>
                </div>
            )}
        </Dialog>
    );
}

function ShareForm({ busy, replacing, onCancel, onCreate }: { busy: boolean; replacing: boolean; onCancel: () => void; onCreate: (o: { days: ExpiryDays; maxUses: number | null; consent: boolean }) => void }) {
    const [days, setDays] = useState<ExpiryDays>(7);
    const [maxUses, setMaxUses] = useState("");
    const [consent, setConsent] = useState(false);
    const uses = maxUses.trim() ? Number(maxUses) : null;
    const usesOk = uses === null || (Number.isInteger(uses) && uses > 0);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (usesOk) onCreate({ days, maxUses: uses, consent });
    };

    return (
        <form className="dialog-form" onSubmit={submit} data-testid="share-form">
            {replacing && <p className="dialog-hint">{t("replaceLinkHint")}</p>}
            <span className="field-label">{t("shareExpires")}</span>
            <div className="choice-row" role="radiogroup" aria-label={t("shareExpires")}>
                {EXPIRY_CHOICES.map((d) => (
                    <button key={d} type="button" className="choice" role="radio" aria-checked={days === d} aria-pressed={days === d} onClick={() => setDays(d)} data-testid={`share-expiry-${d}`}>
                        {t(EXPIRY_LABEL[d])}
                    </button>
                ))}
            </div>
            <label className="field-label" htmlFor="share-max">
                {t("shareMaxUses")}
            </label>
            <input id="share-max" className="input" inputMode="numeric" value={maxUses} placeholder={t("shareUnlimited")} onChange={(e) => setMaxUses(e.target.value.replace(/[^0-9]/g, ""))} data-testid="share-max" />
            <div className="setting share-consent">
                <div className="text">
                    <div className="label" id="share-consent-label">
                        {t("shareLogging")}
                    </div>
                    <div className="desc">{t("shareLoggingHint")}</div>
                </div>
                <button type="button" className="toggle" role="switch" aria-checked={consent} aria-labelledby="share-consent-label" onClick={() => setConsent(!consent)} data-testid="share-consent" />
            </div>
            <div className="dialog-actions">
                <button type="button" className="btn" onClick={onCancel} disabled={busy}>
                    {t("cancel")}
                </button>
                <button className="btn btn-primary" disabled={busy || !usesOk} data-testid="share-create">
                    {t(replacing ? "replaceLink" : "createLink")}
                </button>
            </div>
        </form>
    );
}
