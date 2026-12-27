import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import type { AccountSettings } from "@/api/settings";
import { t, type MessageKey } from "@/i18n";
import {
    DEFAULT_TOPICS,
    newWebhookId,
    TOPICS,
    validWebhookUrl,
    webhooks,
    withWebhookDeleted,
    withWebhookSaved,
    type SecretChange,
    type Topic,
    type Webhook,
} from "@/sessions/notificationsSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { Dialog } from "./Dialog";
import { IconBack, IconChevron } from "./icons";
import { SwitchSetting } from "./SettingControls";

const TOPIC_LABEL = {
    ready: "notifTopicReady",
    permissionRequest: "notifTopicPermission",
    userActionRequest: "notifTopicUserAction",
    connectedServiceAccountSwitch: "notifTopicAccountSwitch",
    connectedServiceQuotaBlocked: "notifTopicQuotaBlocked",
    connectedServiceQuotaRecovered: "notifTopicQuotaRecovered",
} as const satisfies Record<Topic, MessageKey>;

/** Copy for the settings search. */
export const notificationsSearchTexts = () => [t("notifTitle"), t("notifWebhooks"), ...TOPICS.map((k) => t(TOPIC_LABEL[k]))];

/** Webhooks hh calls when an agent finishes, asks for permission or needs you. */
export function NotificationsSettingsScreen() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s = settings ?? {};
    const hooks = webhooks(s);
    // null: closed; "new" or a webhook id
    const [editing, setEditing] = useState<string | null>(null);
    const editingHook = editing && editing !== "new" ? (hooks.find((h) => h.id === editing) ?? null) : null;

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("notifTitle")}</h1>
                    <p className="dialog-hint">{t("notifHint")}</p>
                    <section className="settings-section">
                        <h2>{t("notifWebhooks")}</h2>
                        {hooks.length === 0 && <p className="dialog-hint">{t("notifNone")}</p>}
                        {hooks.map((h) => (
                            <button key={h.id} type="button" className="setting setting-link" onClick={() => setEditing(h.id)} disabled={!loaded} data-testid={`notif-hook-${h.id}`}>
                                <div className="text">
                                    <div className="label mono">{h.url}</div>
                                    <div className="desc">{hookSummary(h)}</div>
                                </div>
                                <IconChevron />
                            </button>
                        ))}
                        <div>
                            <button type="button" className="btn" onClick={() => setEditing("new")} disabled={!loaded} data-testid="notif-add">
                                {t("notifAdd")}
                            </button>
                        </div>
                    </section>
                    {error && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
            {editing && (
                <WebhookDialog
                    settings={s}
                    hook={editingHook}
                    onClose={() => setEditing(null)}
                    onSave={(next, secret) => {
                        void save((x) => withWebhookSaved(x, next, secret));
                        setEditing(null);
                    }}
                    onDelete={
                        editingHook
                            ? () => {
                                  void save((x) => withWebhookDeleted(x, editingHook.id));
                                  setEditing(null);
                              }
                            : undefined
                    }
                />
            )}
        </>
    );
}

function hookSummary(h: Webhook): string {
    const on = TOPICS.filter((k) => h.topics[k]).length;
    return [t(h.enabled ? "optOn" : "optOff"), `${t("notifEvents")} ${on}/${TOPICS.length}`, h.hasSecret ? t("notifSigned") : null].filter(Boolean).join(" · ");
}

function WebhookDialog({
    settings,
    hook,
    onClose,
    onSave,
    onDelete,
}: {
    settings: AccountSettings;
    hook: Webhook | null;
    onClose: () => void;
    onSave: (hook: Omit<Webhook, "hasSecret">, secret: SecretChange) => void;
    onDelete?: () => void;
}) {
    const [url, setUrl] = useState(hook?.url ?? "");
    const [enabled, setEnabled] = useState(hook?.enabled ?? true);
    const [topics, setTopics] = useState<Record<Topic, boolean>>(hook?.topics ?? DEFAULT_TOPICS);
    const [readyText, setReadyText] = useState(hook?.readyIncludeMessageText ?? false);
    const [requestText, setRequestText] = useState(hook?.requestIncludeMessageText ?? true);
    const [secret, setSecret] = useState("");
    const [clearSecret, setClearSecret] = useState(false);
    const [tried, setTried] = useState(false);
    const urlOk = validWebhookUrl(url);

    const setTopic = (k: Topic, on: boolean) =>
        setTopics((p) => ({ ...p, [k]: on, ...(k === "connectedServiceQuotaBlocked" && !on ? { connectedServiceQuotaRecovered: false } : {}) }));

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (!urlOk) return;
        const id = hook?.id ?? newWebhookId(settings, url);
        const change: SecretChange = secret.trim() ? { t: "set", value: secret } : clearSecret ? { t: "clear" } : { t: "keep" };
        onSave({ id, enabled, url: url.trim(), topics, readyIncludeMessageText: readyText, requestIncludeMessageText: requestText }, change);
    };

    return (
        <Dialog title={t(hook ? "notifEdit" : "notifNew")} onClose={onClose} testId="notif-dialog">
            <form className="dialog-form" onSubmit={submit} noValidate>
                <label className="field-label" htmlFor="notif-url">
                    {t("notifUrl")}
                </label>
                <input id="notif-url" className="input mono-input" type="url" autoFocus value={url} spellCheck={false} autoCapitalize="off" placeholder="https://" onChange={(e) => setUrl(e.target.value)} data-testid="notif-url" />
                <p className="dialog-hint">{t("notifUrlHint")}</p>
                <SwitchSetting label={t("notifEnabled")} checked={enabled} onChange={setEnabled} testId="notif-enabled" />

                <h3 className="field-label">{t("notifEvents")}</h3>
                {TOPICS.map((k) => (
                    <SwitchSetting
                        key={k}
                        label={t(TOPIC_LABEL[k])}
                        checked={topics[k]}
                        disabled={k === "connectedServiceQuotaRecovered" && !topics.connectedServiceQuotaBlocked}
                        onChange={(on) => setTopic(k, on)}
                        testId={`notif-topic-${k}`}
                    />
                ))}

                <h3 className="field-label">{t("notifMessageText")}</h3>
                <SwitchSetting label={t("notifReadyText")} checked={readyText} onChange={setReadyText} testId="notif-ready-text" />
                <SwitchSetting label={t("notifRequestText")} checked={requestText} onChange={setRequestText} testId="notif-request-text" />

                <label className="field-label" htmlFor="notif-secret">
                    {t("notifSecret")}
                </label>
                <input
                    id="notif-secret"
                    className="input mono-input"
                    type="password"
                    autoComplete="new-password"
                    value={secret}
                    placeholder={hook?.hasSecret && !clearSecret ? t("notifSecretKept") : ""}
                    onChange={(e) => setSecret(e.target.value)}
                    data-testid="notif-secret"
                />
                <p className="dialog-hint">{t("notifSecretHint")}</p>
                {hook?.hasSecret && !secret && (
                    <div>
                        <button type="button" className="btn" onClick={() => setClearSecret((c) => !c)} data-testid="notif-secret-clear">
                            {t(clearSecret ? "notifSecretKeep" : "notifSecretRemove")}
                        </button>
                    </div>
                )}

                {tried && !urlOk && (
                    <p className="error" role="alert" data-testid="notif-problem">
                        {t("notifUrlInvalid")}
                    </p>
                )}
                <div className="dialog-actions">
                    {onDelete && (
                        <button type="button" className="btn btn-danger" onClick={onDelete} data-testid="notif-delete">
                            {t("delete")}
                        </button>
                    )}
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" data-testid="notif-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
