import { useState } from "react";

import type { AccountSettings } from "@/api/settings";
import { t, type MessageKey } from "@/i18n";
import {
    choiceOf,
    machineReport,
    machineRetentionStatus,
    needsConfirmation,
    policyOf,
    RETENTION_CHOICES,
    retentionPolicy,
    samePolicy,
    withRetention,
    type MachineRetentionStatus,
    type RetentionChoice,
    type RetentionPolicy,
} from "@/sessions/claudeRetentionModel";
import { machineDetail } from "@/sessions/machinesModel";
import { Dialog } from "./Dialog";
import { useMachines } from "./MachinesScreen";
import { BlurSaveText, SelectSetting } from "./SettingControls";

const CHOICE_LABEL = {
    unmanaged: "retUnmanaged",
    providerDefault: "retProviderDefault",
    year: "retYear",
    century: "retCentury",
    custom: "retCustom",
} as const satisfies Record<RetentionChoice, MessageKey>;
const CHOICE_HINT: Partial<Record<RetentionChoice, MessageKey>> = { unmanaged: "retUnmanagedHint", providerDefault: "retProviderDefaultHint" };
const STATUS_LABEL = {
    applied: "retApplied",
    unmanagedStatus: "retNotManaged",
    pending: "retPending",
    unknown: "retUnknown",
    error: "retError",
    managed: "retManaged",
} as const satisfies Record<MachineRetentionStatus, MessageKey>;

/** Claude's local history retention for the whole account, with what each machine reports back. */
export function ClaudeRetentionSection({ settings, loaded, save }: { settings: AccountSettings; loaded: boolean; save: (fn: (s: AccountSettings) => AccountSettings) => Promise<unknown> }) {
    const { rows } = useMachines();
    const machines = (rows ?? []).filter((r) => !r.revokedAt && !r.replacedByMachineId);
    const policy = retentionPolicy(settings);
    const [custom, setCustom] = useState(false);
    const [invalid, setInvalid] = useState(false);
    const [confirm, setConfirm] = useState<RetentionPolicy | undefined>(undefined);
    const choice = custom ? "custom" : choiceOf(policy);

    const apply = (next: RetentionPolicy, confirmed = false) => {
        if (samePolicy(next, policy)) return setCustom(false);
        if (!confirmed && needsConfirmation(next, policy, machines)) return setConfirm(next);
        setConfirm(undefined);
        setCustom(false);
        void save((s) => withRetention(s, next));
    };
    const pick = (c: RetentionChoice) => {
        setInvalid(false);
        if (c === "custom") return setCustom(true);
        const next = policyOf(c);
        if (next !== "invalid") apply(next);
    };

    return (
        <section className="settings-section" data-testid="claude-retention">
            <h2>{t("retTitle")}</h2>
            <SelectSetting<RetentionChoice>
                label={t("retPolicy")}
                hint={t(CHOICE_HINT[choice] ?? "retHint")}
                value={choice}
                options={RETENTION_CHOICES.map((c) => ({ value: c, label: t(CHOICE_LABEL[c]) }))}
                disabled={!loaded}
                onChange={pick}
                testId="claude-retention-policy"
            >
                {choice === "custom" && (
                    <BlurSaveText
                        singleLine
                        maxLength={7}
                        label={t("retDays")}
                        placeholder={t("retDays")}
                        value={policy?.mode === "days" ? String(policy.days) : ""}
                        disabled={!loaded}
                        onSave={(text) => {
                            const next = policyOf("custom", text);
                            setInvalid(next === "invalid");
                            if (next !== "invalid") apply(next);
                        }}
                        testId="claude-retention-days"
                    />
                )}
            </SelectSetting>
            {invalid && <p className="error">{t("retInvalidDays")}</p>}
            {machines.length > 0 && (
                <dl className="info-list" data-testid="claude-retention-machines">
                    {machines.map((r) => {
                        const m = machineDetail(r);
                        const status = machineRetentionStatus(r, policy);
                        const days = machineReport(r).report?.targets.find((x) => x.id === "native")?.currentDays;
                        const parts = [t(STATUS_LABEL[status]), days != null ? `${days.toLocaleString()} ${t("retDaysShort")}` : null, m.online ? null : t("retOffline")];
                        return (
                            <div key={r.id} className="info-row">
                                <dt>{m.name}</dt>
                                <dd>{parts.filter(Boolean).join(" · ")}</dd>
                            </div>
                        );
                    })}
                </dl>
            )}
            {confirm !== undefined && (
                <Dialog title={t("retConfirmTitle")} onClose={() => setConfirm(undefined)} testId="claude-retention-confirm">
                    <p className="dialog-text">{t("retConfirmBody")}</p>
                    <div className="dialog-actions">
                        <button className="btn" onClick={() => setConfirm(undefined)}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-danger" data-testid="confirm" onClick={() => apply(confirm, true)}>
                            {t("retConfirmAction")}
                        </button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
