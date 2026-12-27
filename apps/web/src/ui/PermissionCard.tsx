import { useState } from "react";

import { t } from "@/i18n";
import { allAnswered, answer, askQuestions, decide, togglePick, type PermissionDecision, type PermissionRequest } from "@/sessions/permissionModel";
import { respondToPermission } from "@/store/store";
import { formatToolInput, toolSummary, visibleToolInput } from "@/transcript/toolSummary";

/** The oldest waiting request of a session, answered in place above the composer. */
export function PermissionCard({ sessionId, request, home }: { sessionId: string; request: PermissionRequest; home?: string }) {
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [picks, setPicks] = useState<Record<string, string[]>>({});
    const questions = askQuestions(request);

    const send = async (decision: PermissionDecision) => {
        setBusy(true);
        setFailed(false);
        try {
            await respondToPermission(sessionId, decision);
            // Stay busy: the card leaves when the agent drops the request from agentState.
        } catch {
            setFailed(true);
            setBusy(false);
        }
    };

    if (questions) {
        return (
            <section className="permission-card" data-testid="permission-card">
                <div className="perm-head">
                    <span className="dot" data-status="needs-you" />
                    {t("questionTitle")}
                </div>
                {questions.map((q) => (
                    <div key={q.question} className="perm-question">
                        <div className="perm-question-text">{q.question}</div>
                        <div className="perm-options" role={q.multiSelect ? "group" : "radiogroup"}>
                            {q.options.map((o) => {
                                const on = picks[q.question]?.includes(o.label) ?? false;
                                return (
                                    <button
                                        key={o.label}
                                        type="button"
                                        className="perm-option"
                                        role={q.multiSelect ? "checkbox" : "radio"}
                                        aria-checked={on}
                                        disabled={busy}
                                        onClick={() => setPicks((p) => togglePick(p, q, o.label))}
                                    >
                                        <span className="perm-option-label">{o.label}</span>
                                        {o.description && <span className="perm-option-desc">{o.description}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
                {failed && <div className="perm-error">{t("decisionFailed")}</div>}
                <div className="perm-actions">
                    <button className="btn" disabled={busy} onClick={() => void send(decide(request, "deny"))}>
                        {t("deny")}
                    </button>
                    <button className="btn btn-primary" disabled={busy || !allAnswered(questions, picks)} onClick={() => void send(answer(request, picks))}>
                        {t("sendAnswers")}
                    </button>
                </div>
            </section>
        );
    }

    const summary = toolSummary(request.args, home);
    const input = formatToolInput(visibleToolInput(request.args));

    return (
        <section className="permission-card" data-testid="permission-card">
            <div className="perm-head">
                <span className="dot" data-status="needs-you" />
                {t("permissionTitle")}
                <span className="tool-name">{request.tool}</span>
            </div>
            {summary && <pre className="perm-summary">{summary}</pre>}
            {input && input !== summary && (
                <details className="perm-details">
                    <summary>{t("showMore")}</summary>
                    <pre>{input}</pre>
                </details>
            )}
            {failed && <div className="perm-error">{t("decisionFailed")}</div>}
            <div className="perm-actions">
                <button className="btn" disabled={busy} onClick={() => void send(decide(request, "deny"))}>
                    {t("deny")}
                </button>
                <button className="btn" disabled={busy} onClick={() => void send(decide(request, "allow-session"))}>
                    {t("allowSession")}
                </button>
                <button className="btn btn-primary" disabled={busy} onClick={() => void send(decide(request, "allow"))}>
                    {t("approve")}
                </button>
            </div>
        </section>
    );
}
