import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";

import { ApiError } from "@/api/http";
import type { StoredMessage } from "@/api/sessions";
import { sharingApi, type SharedSession } from "@/api/sharing";
import { t } from "@/i18n";
import { displayPath, parseMetadata, sessionTitle } from "@/sessions/sessionModel";
import { buildTranscript } from "@/transcript/transcriptModel";
import { Logotype } from "./Brand";
import { TranscriptList } from "./TranscriptList";

type State =
    | { kind: "loading" }
    | { kind: "consent" }
    | { kind: "gone" }
    | { kind: "error" }
    | { kind: "ready"; shared: SharedSession; messages: StoredMessage[]; hasMore: boolean };

const ownerName = (o: SharedSession["owner"]) => (o ? [o.firstName, o.lastName].filter(Boolean).join(" ") || o.username || "" : "");

/** What someone with a public link sees: the session, read-only, no sign-in needed. */
export function SharedSessionScreen() {
    const { token = "" } = useParams();
    const [consent, setConsent] = useState(false);
    const [state, setState] = useState<State>({ kind: "loading" });

    useEffect(() => {
        let live = true;
        setState({ kind: "loading" });
        (async () => {
            try {
                const shared = await sharingApi.open(token, consent);
                if (shared.session.encryptionMode !== "plain") throw new ApiError(404, "encrypted");
                const r = await sharingApi.messages(token, consent, shared.messagesAccessToken);
                if (live) setState({ kind: "ready", shared, messages: r.messages, hasMore: r.hasMore });
            } catch (e) {
                if (!live) return;
                if (e instanceof ApiError && e.status === 403 && /consent/i.test(e.code)) setState({ kind: "consent" });
                else if (e instanceof ApiError && e.status === 404) setState({ kind: "gone" });
                else setState({ kind: "error" });
            }
        })();
        return () => {
            live = false;
        };
    }, [token, consent]);

    const ready = state.kind === "ready" ? state : null;
    const meta = useMemo(() => parseMetadata(ready?.shared.session.metadata), [ready?.shared.session.metadata]);
    const built = useMemo(() => buildTranscript(ready?.messages ?? []), [ready?.messages]);

    if (!ready)
        return (
            <main className="center-page" data-testid="shared-session">
                <div className="card shared-card">
                    <Logotype className="card-logo" />
                    {state.kind === "loading" && <p className="dialog-hint">{t("loading")}</p>}
                    {state.kind === "gone" && <p className="dialog-text" data-testid="share-gone">{t("shareNotFound")}</p>}
                    {state.kind === "error" && <p className="dialog-error">{t("errGeneric")}</p>}
                    {state.kind === "consent" && (
                        <>
                            <h1 className="dialog-title">{t("shareConsentTitle")}</h1>
                            <p className="dialog-text">{t("shareConsentText")}</p>
                            <button className="btn btn-primary" onClick={() => setConsent(true)} data-testid="share-agree">
                                {t("shareAgree")}
                            </button>
                        </>
                    )}
                </div>
            </main>
        );

    const owner = ownerName(ready.shared.owner);
    const path = [meta.host, displayPath(meta)].filter(Boolean).join(" · ");
    return (
        <div className="shell shared-shell" data-testid="shared-session">
            <section className="main">
                <div className="session-col">
                    <header className="session-head">
                        <div className="titles">
                            <div className="title">{sessionTitle(meta) || t("sharedSession")}</div>
                            {path && <div className="path">{path}</div>}
                        </div>
                        <span className="status-label">{owner ? t("sharedBy").replace("{name}", owner) : t("readOnly")}</span>
                    </header>
                    <div className="scroller">
                        <div className="column">
                            {ready.hasMore && <p className="msg-notice">{t("shareLatestOnly")}</p>}
                            <div className="transcript" data-testid="shared-transcript">
                                {built.items.length === 0 && <div className="msg-notice">{t("emptyTranscript")}</div>}
                                <TranscriptList items={built.items} home={meta.homeDir} />
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
