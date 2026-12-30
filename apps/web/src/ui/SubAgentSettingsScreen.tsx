import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { t, type MessageKey } from "@/i18n";
import {
    draftOf,
    guidanceEnabled,
    guidanceMaxChars,
    guidanceRules,
    INTENTS,
    newRuleId,
    ruleAgentId,
    ruleFromDraft,
    SPAWN_POLICY_KEYS,
    spawnAllowed,
    withGuidanceMaxChars,
    withRuleDeleted,
    withRuleSaved,
    withSpawnAllowed,
    type GuidanceRule,
    type Intent,
    type RuleDraft,
    type SpawnPolicyKey,
} from "@/sessions/subAgentSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { Dialog } from "./Dialog";
import { IconBack, IconChevron } from "./icons";
import { agentName, KNOWN_AGENTS } from "./NewSessionScreen";
import { BlurSaveText, SwitchSetting } from "./SettingControls";
import { AgentMark, agentMarkId } from "./AgentMark";
import { Select } from "./Select";

const INTENT_LABEL = { review: "sagIntentReview", plan: "sagIntentPlan", delegate: "sagIntentDelegate" } as const satisfies Record<Intent, MessageKey>;

const POLICY_LABEL: Record<SpawnPolicyKey, MessageKey> = {
    allowCustomDirectory: "spCustomDirectory",
    allowCrossMachine: "spCrossMachine",
    allowBackendTargetOverride: "spBackendTarget",
    allowModelOverride: "spModel",
    allowPermissionModeOverride: "spPermissionMode",
    allowAgentModeOverride: "spAgentMode",
    allowConfigOptionOverrides: "spConfigOptions",
    allowProfileOverride: "spProfile",
    allowEnvironmentVariables: "spEnvironment",
    allowConnectedServicesOverride: "spConnectedServices",
    allowMcpSelectionOverride: "spMcp",
    allowTranscriptStorageOverride: "spTranscriptStorage",
};

/** One line under a rule: its kind of run and agent, and whether it is off. */
function ruleSummary(rule: GuidanceRule): string {
    const parts: string[] = [];
    if (rule.suggestedIntent && INTENTS.includes(rule.suggestedIntent)) parts.push(t(INTENT_LABEL[rule.suggestedIntent]));
    const agent = ruleAgentId(rule);
    if (agent) parts.push(agentName(agent));
    if (rule.enabled === false) parts.push(t("optOff"));
    return parts.join(" · ");
}

/** Sub-agent guidance (added to coding agents' system prompts) and what agents may change when they start sessions. */
export function SubAgentSettingsScreen() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s = settings ?? {};
    const rules = guidanceRules(s);
    // null: closed; "new" or a rule id
    const [editing, setEditing] = useState<string | null>(null);
    const editingRule = editing && editing !== "new" ? (rules.find((r) => r.id === editing) ?? null) : null;

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("subAgents")}</h1>
                    <section className="settings-section">
                        <h2>{t("sagGuidance")}</h2>
                        <SwitchSetting
                            label={t("sagGuidanceOn")}
                            hint={t("sagGuidanceOnHint")}
                            checked={guidanceEnabled(s)}
                            disabled={!loaded}
                            onChange={(v) => void save((x) => ({ ...x, executionRunsGuidanceEnabled: v }))}
                            testId="sag-enabled"
                        />
                        <div className="setting">
                            <div className="text">
                                <div className="label">{t("sagBudget")}</div>
                                <div className="desc">{t("sagBudgetHint")}</div>
                            </div>
                            <BlurSaveText
                                singleLine
                                value={String(guidanceMaxChars(s))}
                                placeholder="4000"
                                label={t("sagBudget")}
                                maxLength={8}
                                disabled={!loaded}
                                onSave={(v) => void save((x) => withGuidanceMaxChars(x, v))}
                                testId="sag-budget"
                            />
                        </div>
                    </section>
                    <section className="settings-section">
                        <h2>{t("sagRules")}</h2>
                        {rules.length === 0 && <p className="dialog-hint">{t("sagNoRules")}</p>}
                        {rules.map((r) => {
                            const summary = ruleSummary(r);
                            return (
                                <button key={r.id} type="button" className="setting setting-link" onClick={() => setEditing(r.id)} disabled={!loaded} data-testid={`sag-rule-${r.id}`}>
                                    <div className="text">
                                        <div className="label">{r.title || r.description}</div>
                                        {summary && <div className="desc">{summary}</div>}
                                    </div>
                                    <IconChevron />
                                </button>
                            );
                        })}
                        <div>
                            <button type="button" className="btn" onClick={() => setEditing("new")} disabled={!loaded} data-testid="sag-add">
                                {t("sagAddRule")}
                            </button>
                        </div>
                    </section>
                    <section className="settings-section">
                        <h2>{t("sagPolicy")}</h2>
                        <p className="dialog-hint">{t("sagPolicyHint")}</p>
                        {SPAWN_POLICY_KEYS.map((k) => (
                            <SwitchSetting
                                key={k}
                                label={t(POLICY_LABEL[k])}
                                checked={spawnAllowed(s, k)}
                                disabled={!loaded}
                                onChange={(v) => void save((x) => withSpawnAllowed(x, k, v))}
                                testId={`sag-policy-${k}`}
                            />
                        ))}
                    </section>
                    {error && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
            {editing && (
                <RuleDialog
                    rule={editingRule}
                    onClose={() => setEditing(null)}
                    onSave={(d) => {
                        const id = editingRule?.id ?? newRuleId();
                        void save((x) => withRuleSaved(x, ruleFromDraft(id, d, editingRule)));
                        setEditing(null);
                    }}
                    onDelete={
                        editingRule
                            ? () => {
                                  void save((x) => withRuleDeleted(x, editingRule.id));
                                  setEditing(null);
                              }
                            : undefined
                    }
                />
            )}
        </>
    );
}

function RuleDialog({ rule, onClose, onSave, onDelete }: { rule: GuidanceRule | null; onClose: () => void; onSave: (d: RuleDraft) => void; onDelete?: () => void }) {
    const [d, setD] = useState<RuleDraft>(() => draftOf(rule));
    const set = <K extends keyof RuleDraft>(k: K, v: RuleDraft[K]) => setD((p) => ({ ...p, [k]: v }));
    const canSave = d.description.trim().length > 0;
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (canSave) onSave(d);
    };
    return (
        <Dialog title={t(rule ? "sagEditRule" : "sagNewRule")} onClose={onClose} testId="sag-rule-dialog">
            <form className="dialog-form" onSubmit={submit}>
                <label className="field-label" htmlFor="sag-title">
                    {t("sagRuleTitle")}
                </label>
                <input id="sag-title" className="input" value={d.title} maxLength={120} onChange={(e) => set("title", e.target.value)} data-testid="sag-rule-title" />
                <label className="field-label" htmlFor="sag-text">
                    {t("sagRuleText")}
                </label>
                <textarea id="sag-text" className="input textarea" rows={4} autoFocus value={d.description} maxLength={4000} onChange={(e) => set("description", e.target.value)} data-testid="sag-rule-text" />
                <label className="field-label" htmlFor="sag-intent">
                    {t("sagIntent")}
                </label>
                <Select<Intent | "">
                    id="sag-intent"
                    className="input"
                    value={d.intent}
                    options={[{ value: "", label: t("sagAny") }, ...INTENTS.map((i) => ({ value: i, label: t(INTENT_LABEL[i]) }))]}
                    onChange={(intent) => set("intent", intent)}
                    testId="sag-rule-intent"
                />
                <label className="field-label" htmlFor="sag-agent">
                    {t("sagAgent")}
                </label>
                <Select
                    id="sag-agent"
                    className="input"
                    value={d.agentId}
                    options={[{ value: "", label: t("sagAny") }, ...[...new Set([...KNOWN_AGENTS, ...(d.agentId ? [d.agentId] : [])])].map((id) => ({ value: id, label: agentName(id), icon: <AgentMark agent={agentMarkId(id)} size={14} /> }))]}
                    onChange={(agentId) => set("agentId", agentId)}
                    testId="sag-rule-agent"
                />
                <label className="field-label" htmlFor="sag-model">
                    {t("sagModel")}
                </label>
                <input id="sag-model" className="input" value={d.modelId} maxLength={200} onChange={(e) => set("modelId", e.target.value)} data-testid="sag-rule-model" />
                <label className="field-label" htmlFor="sag-examples">
                    {t("sagExamples")}
                </label>
                <textarea id="sag-examples" className="input textarea" rows={2} value={d.examples} maxLength={4000} onChange={(e) => set("examples", e.target.value)} data-testid="sag-rule-examples" />
                <SwitchSetting label={t("sagRuleOn")} checked={d.enabled} onChange={(v) => set("enabled", v)} testId="sag-rule-enabled" />
                <div className="dialog-actions">
                    {onDelete && (
                        <button type="button" className="btn btn-danger" onClick={onDelete} data-testid="sag-rule-delete">
                            {t("delete")}
                        </button>
                    )}
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" disabled={!canSave} data-testid="sag-rule-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
