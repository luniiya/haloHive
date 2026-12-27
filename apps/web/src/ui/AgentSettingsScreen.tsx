import { useState } from "react";
import { Link, useParams } from "react-router";

import type { AccountSettings } from "@/api/settings";
import { t } from "@/i18n";
import {
    backendEnabled,
    CLI_SOURCES,
    cliSource,
    fieldValue,
    PROVIDER_SECTIONS,
    validJsonObject,
    withBackendEnabled,
    withCliSource,
    withField,
    type CliSource,
    type ProviderField,
} from "@/sessions/providerSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { ClaudeRetentionSection } from "./ClaudeRetentionSection";
import { IconBack } from "./icons";
import { agentName } from "./NewSessionScreen";
import { FIELD_COPY, optionLabel, SECTION_TITLE } from "./providerLabels";
import { BlurSaveText, SelectSetting, SwitchSetting } from "./SettingControls";

const SOURCE_LABEL = { auto: "cliSourceAuto", "system-first": "cliSourceSystem", "managed-first": "cliSourceManaged" } as const satisfies Record<CliSource, string>;

/** One agent's settings: whether it is offered, which install runs, and its provider options. */
export function AgentSettingsScreen() {
    const { id = "" } = useParams();
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s = settings ?? {};
    const on = backendEnabled(s, id);

    return (
        <>
            <header className="session-head">
                <Link to="/settings/agents" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{agentName(id)}</h1>
                    <section className="settings-section">
                        <SwitchSetting
                            label={t("agentEnabled")}
                            hint={t("agentEnabledHint")}
                            checked={on}
                            disabled={!loaded}
                            onChange={(v) => void save((x) => withBackendEnabled(x, id, v))}
                            testId="agent-enabled"
                        />
                        <SelectSetting<CliSource>
                            label={t("cliSource")}
                            hint={t("cliSourceHint")}
                            value={cliSource(s, id)}
                            options={CLI_SOURCES.map((v) => ({ value: v, label: t(SOURCE_LABEL[v]) }))}
                            disabled={!loaded}
                            onChange={(v) => void save((x) => withCliSource(x, id, v))}
                            testId="agent-cli-source"
                        />
                    </section>
                    {(PROVIDER_SECTIONS[id] ?? []).map((sec) => (
                        <section className="settings-section" key={sec.id}>
                            <h2>{t(SECTION_TITLE[sec.id] ?? "provOptions")}</h2>
                            {sec.fields.map((f) => (
                                <FieldRow key={f.key} field={f} settings={s} disabled={!loaded} save={(v) => void save((x) => withField(x, f, v))} />
                            ))}
                        </section>
                    ))}
                    {id === "claude" && <ClaudeRetentionSection settings={s} loaded={loaded} save={save} />}
                    {error && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
        </>
    );
}

function FieldRow({ field: f, settings, disabled, save }: { field: ProviderField; settings: AccountSettings; disabled: boolean; save: (v: unknown) => void }) {
    const [labelKey, hintKey] = FIELD_COPY[f.key] ?? [];
    const label = labelKey ? t(labelKey) : f.key;
    const hint = hintKey ? t(hintKey) : undefined;
    const value = fieldValue(settings, f);
    const testId = `agent-field-${f.key}`;
    const [jsonError, setJsonError] = useState(false);

    switch (f.kind) {
        case "bool":
            return <SwitchSetting label={label} hint={hint} checked={value as boolean} disabled={disabled} onChange={save} testId={testId} />;
        case "enum":
            return <SelectSetting label={label} hint={hint} value={value as string} options={f.options.map((o) => ({ value: o, label: optionLabel(o) }))} disabled={disabled} onChange={save} testId={testId} />;
        case "multi": {
            const picked = value as readonly string[];
            return (
                <div className="setting setting-stack">
                    <div className="text">
                        <div className="label">{label}</div>
                        {hint && <div className="desc">{hint}</div>}
                    </div>
                    <div className="setting-list">
                        {f.options.map((o) => (
                            <SwitchSetting
                                key={o}
                                label={optionLabel(o)}
                                checked={picked.includes(o)}
                                disabled={disabled}
                                onChange={(next) => save(next ? [...picked, o] : picked.filter((p) => p !== o))}
                                testId={`${testId}-${o}`}
                            />
                        ))}
                    </div>
                </div>
            );
        }
        case "number":
        case "text": {
            const json = f.kind === "text" && f.json;
            const shown = value === null ? "" : String(value);
            const onSave = (text: string) => {
                if (json && !validJsonObject(text)) return setJsonError(true);
                setJsonError(false);
                save(text);
            };
            const input = (
                <BlurSaveText
                    singleLine={!json}
                    value={shown}
                    placeholder={f.kind === "number" && f.default !== null ? String(f.default) : json ? "{}" : ""}
                    label={label}
                    maxLength={f.kind === "text" ? f.maxLength : 12}
                    disabled={disabled}
                    onSave={onSave}
                    testId={testId}
                />
            );
            const text = (
                <div className="text">
                    <div className="label">{label}</div>
                    {hint && <div className="desc">{hint}</div>}
                    {jsonError && (
                        <div className="desc error" role="alert">
                            {t("jsonObjectInvalid")}
                        </div>
                    )}
                </div>
            );
            return json ? (
                <div className="setting setting-stack">
                    {text}
                    {input}
                </div>
            ) : (
                <div className="setting">
                    {text}
                    {input}
                </div>
            );
        }
    }
}
