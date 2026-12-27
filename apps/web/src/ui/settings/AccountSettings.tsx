import { useCallback, useEffect, useState, type FormEvent } from "react";

import { accountApi } from "@/api/account";
import type { DeviceInfo } from "@/api/admin";
import type { Account } from "@/api/auth";
import { authErrorKey } from "@/api/authErrors";
import { t } from "@/i18n";
import { setAccount, signOut, useStore } from "@/store/store";
import { DeviceList } from "../DeviceList";
import { Dialog } from "../Dialog";
import { SettingsPage, SettingsSection } from "./SettingsPage";

export const accountSearchTexts = () => [
    t("account"),
    t("accountHint"),
    t("accountName"),
    t("username"),
    t("email"),
    t("password"),
    t("changePassword"),
    t("devices"),
    t("signOutOthers"),
    t("signOut"),
];

type Field = "displayName" | "username" | "email";

export function AccountSettings() {
    const account = useStore((s) => (s.auth.status === "signed-in" ? s.auth.account : null));
    const [editing, setEditing] = useState<Field | null>(null);
    const [password, setPassword] = useState(false);
    const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
    const [devicesError, setDevicesError] = useState(false);

    const loadDevices = useCallback(() => {
        accountApi
            .devices()
            .then((r) => setDevices(r.sessions))
            .catch(() => setDevices([]));
    }, []);
    useEffect(loadDevices, [loadDevices]);

    const devicesAct = (work: () => Promise<unknown>) => {
        setDevicesError(false);
        work().then(loadDevices, () => setDevicesError(true));
    };

    if (!account) return <SettingsPage title={t("account")} testId="settings-page-account">{null}</SettingsPage>;
    const others = (devices ?? []).filter((d) => !d.current).length;

    return (
        <SettingsPage title={t("account")} testId="settings-page-account">
            <SettingsSection title={t("profile")}>
                <AccountRow label={t("accountName")} value={account.displayName} empty={t("notSet")} action={t("edit")} testId="account-name" onEdit={() => setEditing("displayName")} />
                <AccountRow label={t("username")} value={`@${account.username}`} action={t("edit")} testId="account-username" onEdit={() => setEditing("username")} />
                <AccountRow
                    label={t("email")}
                    value={account.email ?? null}
                    empty={t("noEmail")}
                    action={account.email ? t("edit") : t("add")}
                    testId="account-email"
                    onEdit={() => setEditing("email")}
                />
            </SettingsSection>

            <SettingsSection title={t("password")}>
                <AccountRow label={t("password")} value="••••••••" action={t("changePassword")} testId="account-password" onEdit={() => setPassword(true)} />
            </SettingsSection>

            <SettingsSection title={t("devices")} hint={t("devicesHint")}>
                <DeviceList devices={devices} onRevoke={(d) => devicesAct(() => accountApi.revokeDevice(d.id))} />
                {devicesError && <p className="error">{t("errGeneric")}</p>}
                {others > 1 && (
                    <div className="setting-actions">
                        <button className="btn btn-small" onClick={() => devicesAct(() => accountApi.revokeOtherDevices())} data-testid="account-sign-out-others">
                            {t("signOutOthers")}
                        </button>
                    </div>
                )}
            </SettingsSection>

            <SettingsSection>
                <div className="setting">
                    <div className="text">
                        <div className="label" data-testid="settings-account">
                            {account.displayName || account.username}
                        </div>
                        <div className="desc">
                            @{account.username}
                            {account.isAdmin ? ` · ${t("roleAdmin")}` : ""}
                        </div>
                    </div>
                    <button className="btn btn-small" onClick={() => void signOut()} data-testid="settings-sign-out">
                        {t("signOut")}
                    </button>
                </div>
            </SettingsSection>

            {editing && <FieldDialog field={editing} account={account} onClose={() => setEditing(null)} />}
            {password && <PasswordDialog onClose={() => setPassword(false)} onDone={loadDevices} />}
        </SettingsPage>
    );
}

export function AccountRow({ label, value, empty, action, testId, onEdit }: { label: string; value: string | null; empty?: string; action: string; testId: string; onEdit: () => void }) {
    return (
        <div className="setting">
            <div className="text">
                <div className="label">{label}</div>
                <div className="desc" data-testid={`${testId}-value`}>
                    {value || empty}
                </div>
            </div>
            <button className="btn btn-small" onClick={onEdit} data-testid={`${testId}-edit`}>
                {action}
            </button>
        </div>
    );
}

const FIELD_TITLE = { displayName: "accountName", username: "username", email: "email" } as const;

/** Edits one profile field; the email one can also remove the address. */
function FieldDialog({ field, account, onClose }: { field: Field; account: Account; onClose: () => void }) {
    const initial = (field === "email" ? account.email : field === "username" ? account.username : account.displayName) ?? "";
    const [value, setValue] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const save = async (next: string | null) => {
        setBusy(true);
        setError(null);
        try {
            setAccount(await accountApi.update({ [field]: next }));
            onClose();
        } catch (err) {
            setError(t(authErrorKey(err)));
            setBusy(false);
        }
    };
    const submit = (e: FormEvent) => {
        e.preventDefault();
        void save(field === "username" ? value.trim().toLowerCase() : value.trim() || null);
    };

    return (
        <Dialog title={t(FIELD_TITLE[field])} onClose={onClose} testId="account-field-dialog">
            <form className="dialog-form" onSubmit={submit}>
                <input
                    className="input"
                    autoFocus
                    type={field === "email" ? "email" : "text"}
                    autoCapitalize={field === "displayName" ? undefined : "off"}
                    autoComplete={field === "email" ? "email" : field === "username" ? "username" : "name"}
                    aria-label={t(FIELD_TITLE[field])}
                    placeholder={field === "email" ? "you@example.com" : ""}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    data-testid="account-field-input"
                />
                {field === "email" && <p className="dialog-hint">{t("emailHint")}</p>}
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    {field === "email" && account.email && (
                        <button type="button" className="btn btn-danger dialog-action-start" onClick={() => void save(null)} disabled={busy} data-testid="account-email-remove">
                            {t("remove")}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={busy || (field === "username" && !value.trim()) || value === initial} data-testid="account-field-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

function PasswordDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [signOutOthers, setSignOutOthers] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<number | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const r = await accountApi.changePassword({ currentPassword: current, newPassword: next, signOutOthers });
            setDone(r.revokedSessionCount);
            onDone();
        } catch (err) {
            setError(t(authErrorKey(err)));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog title={t("changePassword")} onClose={onClose} testId="account-password-dialog">
            {done !== null ? (
                <>
                    <p className="dialog-text" data-testid="account-password-done">
                        {done > 0 ? t("passwordChangedSignedOut").replace("{n}", String(done)) : t("passwordChanged")}
                    </p>
                    <div className="dialog-actions">
                        <button className="btn btn-primary" onClick={onClose}>
                            {t("close")}
                        </button>
                    </div>
                </>
            ) : (
                <form className="dialog-form" onSubmit={submit}>
                    <label className="field">
                        <span>{t("currentPassword")}</span>
                        <input className="input" type="password" autoFocus autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} data-testid="account-current-password" />
                    </label>
                    <label className="field">
                        <span>{t("newPassword")}</span>
                        <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} data-testid="account-new-password" />
                    </label>
                    <div className="setting">
                        <div className="text">
                            <div className="label" id="account-sign-out-others-label">
                                {t("signOutOthers")}
                            </div>
                        </div>
                        <button type="button" className="toggle" role="switch" aria-checked={signOutOthers} aria-labelledby="account-sign-out-others-label" onClick={() => setSignOutOthers(!signOutOthers)} />
                    </div>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button type="button" className="btn" onClick={onClose} disabled={busy}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-primary" disabled={busy || !current || !next} data-testid="account-password-save">
                            {t("changePassword")}
                        </button>
                    </div>
                </form>
            )}
        </Dialog>
    );
}
