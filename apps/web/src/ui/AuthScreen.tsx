import { useState, type FormEvent } from "react";

import type { SetupStatus } from "@/api/auth";
import { authErrorKey } from "@/api/authErrors";
import { t } from "@/i18n";
import { authenticate } from "@/store/store";
import { Logotype } from "./Brand";

type Mode = "setup" | "login" | "register";

export function AuthScreen({ setup }: { setup: SetupStatus }) {
    const [mode, setMode] = useState<Mode>(setup.needsSetup ? "setup" : "login");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const title = mode === "setup" ? t("setupTitle") : mode === "register" ? t("registerTitle") : t("signInTitle");
    const subtitle = mode === "setup" ? t("setupSubtitle") : mode === "login" ? t("signInSubtitle") : null;
    const action = mode === "setup" ? t("setupAction") : mode === "register" ? t("registerAction") : t("signIn");
    const creating = mode !== "login";

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await authenticate(mode, username.trim().toLowerCase(), password);
        } catch (err) {
            setError(t(authErrorKey(err)));
            setBusy(false);
        }
    }

    return (
        <main className="center-page">
            <form className="card" onSubmit={submit}>
                <Logotype className="card-logo" />
                <div>
                    <h1>{title}</h1>
                    {subtitle && <p className="sub">{subtitle}</p>}
                </div>
                <label className="field">
                    <span>{t("username")}</span>
                    <input
                        className="input"
                        name="username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                    {creating && <small className="hint">{t("usernameRule")}</small>}
                </label>
                <label className="field">
                    <span>{t("password")}</span>
                    <input
                        className="input"
                        type="password"
                        name="password"
                        autoComplete={creating ? "new-password" : "current-password"}
                        required
                        minLength={creating ? 8 : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    {creating && <small className="hint">{t("passwordRule")}</small>}
                </label>
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}
                <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                    {action}
                </button>
                {mode !== "setup" && setup.registration === "open" && (
                    <p className="switch-line">
                        {mode === "login" ? t("noAccount") : t("haveAccount")}{" "}
                        <button type="button" className="link-btn" onClick={() => (setMode(mode === "login" ? "register" : "login"), setError(null))}>
                            {mode === "login" ? t("registerAction") : t("signIn")}
                        </button>
                    </p>
                )}
            </form>
        </main>
    );
}
