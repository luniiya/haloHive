import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";

import { deviceApi, formatUserCode, normalizeUserCode, type DeviceRequest } from "@/api/device";
import { ApiError } from "@/api/http";
import { t, type MessageKey } from "@/i18n";
import { Logotype } from "./Brand";

type View =
    | { kind: "enter"; error?: MessageKey }
    | { kind: "loading" }
    | { kind: "ask"; request: DeviceRequest; busy: boolean; error?: MessageKey }
    | { kind: "done"; message: MessageKey };

const finalMessage = (state: DeviceRequest["state"]): MessageKey | null =>
    state === "approved" ? "deviceApproved" : state === "denied" ? "deviceDenied" : state === "expired" ? "deviceExpired" : state === "consumed" ? "deviceUsed" : null;

const errorMessage = (e: unknown): MessageKey => {
    const code = e instanceof ApiError ? e.code : "";
    if (code === "not-found" || (e instanceof ApiError && e.status === 404)) return "deviceNotFound";
    if (code === "expired") return "deviceExpired";
    if (code === "already-decided") return "deviceUsed";
    return "errGeneric";
};

export function DevicePage() {
    const [params, setParams] = useSearchParams();
    const code = normalizeUserCode(params.get("code") ?? "");
    const [view, setView] = useState<View>(code ? { kind: "loading" } : { kind: "enter" });
    const [input, setInput] = useState("");

    useEffect(() => {
        if (!code) return setView({ kind: "enter" });
        let live = true;
        setView({ kind: "loading" });
        deviceApi
            .get(code)
            .then((request) => {
                if (!live) return;
                const done = finalMessage(request.state);
                setView(done ? { kind: "done", message: done } : { kind: "ask", request, busy: false });
            })
            .catch((e) => live && setView({ kind: "enter", error: errorMessage(e) }));
        return () => {
            live = false;
        };
    }, [code]);

    const submitCode = (e: FormEvent) => {
        e.preventDefault();
        const c = normalizeUserCode(input);
        if (c) setParams({ code: c });
    };

    const decide = async (approve: boolean) => {
        if (view.kind !== "ask") return;
        setView({ ...view, busy: true, error: undefined });
        try {
            await (approve ? deviceApi.approve(code) : deviceApi.deny(code));
            setView({ kind: "done", message: approve ? "deviceApproved" : "deviceDenied" });
        } catch (e) {
            setView({ ...view, busy: false, error: errorMessage(e) });
        }
    };

    return (
        <main className="center-page">
            <div className="card">
                <Link to="/" aria-label="haloHive">
                    <Logotype className="card-logo" />
                </Link>
                <h1>{t("deviceTitle")}</h1>

                {view.kind === "enter" && (
                    <form style={{ display: "grid", gap: 14 }} onSubmit={submitCode}>
                        <p className="sub" style={{ margin: 0 }}>{t("deviceEnterCode")}</p>
                        <label className="field">
                            <span>{t("deviceCode")}</span>
                            <input
                                className="input"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder="ABCD-EFGH"
                                autoCapitalize="characters"
                                autoComplete="one-time-code"
                                spellCheck={false}
                                style={{ fontFamily: "var(--mono)", letterSpacing: "0.08em" }}
                                autoFocus
                            />
                        </label>
                        {view.error && <p className="error" role="alert">{t(view.error)}</p>}
                        <button className="btn btn-primary btn-block" type="submit" disabled={!normalizeUserCode(input)}>
                            {t("deviceContinue")}
                        </button>
                    </form>
                )}

                {view.kind === "ask" && (
                    <>
                        <p className="sub" style={{ margin: 0 }}>{t("deviceAsk")}</p>
                        <div className="code-display">{formatUserCode(view.request.userCode)}</div>
                        <dl className="kv">
                            {view.request.label && (
                                <>
                                    <dt>{view.request.kind}</dt>
                                    <dd>{view.request.label}</dd>
                                </>
                            )}
                            {view.request.requestIp && (
                                <>
                                    <dt>{t("deviceFrom")}</dt>
                                    <dd>{view.request.requestIp}</dd>
                                </>
                            )}
                        </dl>
                        {view.error && <p className="error" role="alert">{t(view.error)}</p>}
                        <div className="row">
                            <button className="btn" disabled={view.busy} onClick={() => void decide(false)}>
                                {t("deny")}
                            </button>
                            <button className="btn btn-primary" disabled={view.busy} onClick={() => void decide(true)}>
                                {t("approve")}
                            </button>
                        </div>
                    </>
                )}

                {view.kind === "done" && <p style={{ margin: 0 }}>{t(view.message)}</p>}
            </div>
        </main>
    );
}
