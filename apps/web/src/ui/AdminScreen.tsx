import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";

import { adminApi, type AdminUser, type DeviceInfo, type ServerInfo } from "@/api/admin";
import { authErrorKey } from "@/api/authErrors";
import { locale, t } from "@/i18n";
import { formatUptime, sortUsers } from "@/sessions/adminModel";
import { DeviceList } from "./DeviceList";
import { relativeTime } from "@/sessions/sessionModel";
import { useStore } from "@/store/store";
import { Dialog } from "./Dialog";
import { IconBack } from "./icons";
import { InfoSection } from "./MachinesScreen";

type Open = null | { kind: "create" } | { kind: "password" | "delete"; user: AdminUser };

/** Server admin: server facts, registration, accounts and their devices. */
export function AdminScreen() {
    const me = useStore((s) => (s.auth.status === "signed-in" ? s.auth.account : null));
    const [server, setServer] = useState<ServerInfo | null>(null);
    const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);
    const [users, setUsers] = useState<AdminUser[] | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [open, setOpen] = useState<Open>(null);
    const [failed, setFailed] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const [s, st, u] = await Promise.all([adminApi.server(), adminApi.settings(), adminApi.users()]);
            setServer(s);
            setRegistrationOpen(st.registrationOpen);
            setUsers(sortUsers(u.users));
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, []);
    useEffect(() => void load(), [load]);

    const act = async (work: () => Promise<unknown>) => {
        setError(null);
        try {
            await work();
            await load();
            return true;
        } catch (e) {
            setError(t(authErrorKey(e)));
            return false;
        }
    };

    const now = Date.now();
    const facts: [string, string, boolean?][] = server
        ? [
              [t("serverVersion"), server.version, true],
              [t("serverUptime"), formatUptime(server.uptimeSec)],
              [t("serverDatabase"), server.dbEngine],
              [t("adminUsers"), String(server.counts.users)],
              [t("machines"), String(server.counts.machines)],
              [t("sessions"), String(server.counts.agentSessions)],
              [t("serverOnlineDevices"), String(server.counts.onlineDevices)],
          ]
        : [];

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column machine admin">
                    <div className="page-title">
                        <h1>{t("serverAdmin")}</h1>
                    </div>
                    {failed && <p className="error">{t("errGeneric")}</p>}
                    {error && !open && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}

                    {server && <InfoSection title={t("server")} rows={facts} />}

                    {registrationOpen !== null && (
                        <section className="machine-section">
                            <div className="setting">
                                <div className="text">
                                    <div className="label" id="reg-label">
                                        {t("openRegistration")}
                                    </div>
                                    <div className="desc">{t("openRegistrationHint")}</div>
                                </div>
                                <button
                                    className="toggle"
                                    role="switch"
                                    aria-checked={registrationOpen}
                                    aria-labelledby="reg-label"
                                    onClick={() => void act(() => adminApi.updateSettings({ registrationOpen: !registrationOpen }))}
                                    data-testid="admin-registration"
                                />
                            </div>
                        </section>
                    )}

                    {users && (
                        <section className="machine-section">
                            <div className="section-head">
                                <h2>{t("adminUsers")}</h2>
                                <button className="btn btn-small btn-primary" onClick={() => setOpen({ kind: "create" })} data-testid="admin-new-user">
                                    {t("addUser")}
                                </button>
                            </div>
                            <div className="user-list">
                                {users.map((u) => (
                                    <div key={u.id} className="user-entry" data-testid={`user-${u.username}`}>
                                        <button className="session-item user-row" aria-expanded={expanded === u.id} onClick={() => setExpanded(expanded === u.id ? null : u.id)}>
                                            <span className="dot" data-status={u.disabledAt ? "offline" : "online"} />
                                            <span className="title">
                                                {u.displayName || u.username}
                                                {u.isAdmin && <span className="tag">{t("roleAdmin")}</span>}
                                                {u.disabledAt && <span className="tag">{t("userDisabled")}</span>}
                                                {u.id === me?.id && <span className="tag">{t("you")}</span>}
                                            </span>
                                            <span className="when">{u.lastSeenAt ? relativeTime(u.lastSeenAt, now, locale) : "—"}</span>
                                            <span className="meta">
                                                @{u.username} · {t("userCounts").replace("{m}", String(u.machineCount)).replace("{s}", String(u.sessionCount))}
                                            </span>
                                        </button>
                                        {expanded === u.id && <UserDetail user={u} self={u.id === me?.id} act={act} onOpen={setOpen} />}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            </div>

            {open?.kind === "create" && <CreateUserDialog onClose={() => setOpen(null)} onCreated={() => (setOpen(null), void load())} />}
            {open?.kind === "password" && <PasswordDialog user={open.user} onClose={() => setOpen(null)} />}
            {open?.kind === "delete" && (
                <Dialog title={t("deleteUser")} onClose={() => setOpen(null)} testId="confirm-delete-user">
                    <p className="dialog-text">{t("deleteUserConfirm").replace("{name}", open.user.username)}</p>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button className="btn" onClick={() => setOpen(null)}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-danger" data-testid="confirm" onClick={() => void act(() => adminApi.deleteUser(open.user.id)).then((ok) => ok && setOpen(null))}>
                            {t("delete")}
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );
}

function UserDetail({ user, self, act, onOpen }: { user: AdminUser; self: boolean; act: (w: () => Promise<unknown>) => Promise<boolean>; onOpen: (o: Open) => void }) {
    const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
    const loadDevices = useCallback(() => {
        adminApi
            .user(user.id)
            .then((r) => setDevices(r.devices))
            .catch(() => setDevices([]));
    }, [user.id]);
    useEffect(loadDevices, [loadDevices]);
    return (
        <div className="user-detail" data-testid="user-detail">
            <div className="machine-actions">
                <button className="btn btn-small" disabled={self} onClick={() => void act(() => adminApi.updateUser(user.id, { isAdmin: !user.isAdmin }))} data-testid="user-admin">
                    {user.isAdmin ? t("removeAdmin") : t("makeAdmin")}
                </button>
                <button className="btn btn-small" disabled={self} onClick={() => void act(() => adminApi.updateUser(user.id, { disabled: !user.disabledAt }))} data-testid="user-disable">
                    {user.disabledAt ? t("enableUser") : t("disableUser")}
                </button>
                <button className="btn btn-small" onClick={() => onOpen({ kind: "password", user })} data-testid="user-password">
                    {t("resetPassword")}
                </button>
                <button className="btn btn-small btn-danger" disabled={self} onClick={() => onOpen({ kind: "delete", user })} data-testid="user-delete">
                    {t("delete")}
                </button>
            </div>
            <h3 className="field-label">{t("devices")}</h3>
            <DeviceList devices={devices} onRevoke={(d) => void act(() => adminApi.revokeDevice(d.id)).then(loadDevices)} />
        </div>
    );
}

function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await adminApi.createUser({ username: username.trim().toLowerCase(), password, isAdmin });
            onCreated();
        } catch (err) {
            setError(t(authErrorKey(err)));
            setBusy(false);
        }
    };
    return (
        <Dialog title={t("addUser")} onClose={onClose} testId="create-user">
            <form className="dialog-form" onSubmit={submit}>
                <label className="field">
                    <span>{t("username")}</span>
                    <input className="input" autoFocus autoCapitalize="off" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} data-testid="new-username" />
                </label>
                <label className="field">
                    <span>{t("password")}</span>
                    <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="new-password" />
                </label>
                <div className="setting">
                    <div className="text">
                        <div className="label" id="new-admin-label">
                            {t("roleAdmin")}
                        </div>
                    </div>
                    <button type="button" className="toggle" role="switch" aria-checked={isAdmin} aria-labelledby="new-admin-label" onClick={() => setIsAdmin(!isAdmin)} />
                </div>
                {error && <p className="dialog-error">{error}</p>}
                <div className="dialog-actions">
                    <button type="button" className="btn" onClick={onClose} disabled={busy}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={busy || !username.trim() || !password} data-testid="create-user-save">
                        {t("addUser")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

function PasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<number | null>(null);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const r = await adminApi.resetPassword(user.id, password);
            setDone(r.revokedSessionCount);
        } catch (err) {
            setError(t(authErrorKey(err)));
        } finally {
            setBusy(false);
        }
    };
    return (
        <Dialog title={`${t("resetPassword")}: ${user.username}`} onClose={onClose} testId="reset-password">
            {done !== null ? (
                <>
                    <p className="dialog-text" data-testid="password-done">
                        {t("passwordResetDone").replace("{n}", String(done))}
                    </p>
                    <div className="dialog-actions">
                        <button className="btn btn-primary" onClick={onClose}>
                            {t("close")}
                        </button>
                    </div>
                </>
            ) : (
                <form className="dialog-form" onSubmit={submit}>
                    <input className="input" type="password" autoFocus autoComplete="new-password" aria-label={t("newPassword")} placeholder={t("newPassword")} value={password} onChange={(e) => setPassword(e.target.value)} data-testid="reset-input" />
                    <p className="dialog-hint">{t("resetPasswordHint")}</p>
                    {error && <p className="dialog-error">{error}</p>}
                    <div className="dialog-actions">
                        <button type="button" className="btn" onClick={onClose} disabled={busy}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-primary" disabled={busy || !password} data-testid="reset-save">
                            {t("resetPassword")}
                        </button>
                    </div>
                </form>
            )}
        </Dialog>
    );
}
