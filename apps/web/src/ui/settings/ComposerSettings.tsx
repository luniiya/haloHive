import { useMemo } from "react";

import { t, type MessageKey } from "@/i18n";
import { BUSY_SENDS, busySend, enterSends, QUEUE_DRAIN_MODES, QUEUE_TIMINGS, sessionSettings, withBusySend, withEnterSends, withSessionSetting, type BusySend } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { coarsePointer } from "../pointer";
import { SelectSetting, SwitchSetting } from "../SettingControls";
import { SaveError, SettingsPage, SettingsSection } from "./SettingsPage";

const DRAIN_LABEL: Record<(typeof QUEUE_DRAIN_MODES)[number], MessageKey> = { one_at_a_time: "queueOneAtATime", drain_all: "queueAllAtOnce" };
const TIMING_LABEL: Record<(typeof QUEUE_TIMINGS)[number], MessageKey> = { after_foreground_ready: "queueWhenReady", after_runtime_idle: "queueWhenIdle" };
export const choices = <T extends string>(values: readonly T[], labels: Record<T, MessageKey>) => values.map((value) => ({ value, label: t(labels[value]) }));

export const composerSearchTexts = () => [
    t("composerTitle"),
    t("composerHint"),
    t("enterSends"),
    t("enterSendsTouch"),
    t("enterSendsHint"),
    t("busySend"),
    t("busySendHint"),
    t("busySendSteer"),
    t("busySendWait"),
    t("queuedMessages"),
    t("queuedMessagesHint"),
    t("queueDelivery"),
    t("queueDeliveryHint"),
];

export function ComposerSettings() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s0 = settings ?? {};
    const session = sessionSettings(s0);
    const touch = useMemo(coarsePointer, []);

    return (
        <SettingsPage title={t("composerTitle")} testId="settings-page-composer">
            <SettingsSection title={t("composerTyping")}>
                <SwitchSetting
                    label={t(touch ? "enterSendsTouch" : "enterSends")}
                    hint={t("enterSendsHint")}
                    checked={enterSends(s0, touch)}
                    disabled={!loaded}
                    onChange={(on) => void save((s) => withEnterSends(s, touch, on))}
                    testId="settings-enter-sends"
                />
            </SettingsSection>
            <SettingsSection title={t("composerSending")}>
                <SelectSetting<BusySend>
                    label={t("busySend")}
                    hint={t("busySendHint")}
                    value={busySend(s0)}
                    options={BUSY_SENDS.map((v) => ({ value: v, label: t(v === "steer" ? "busySendSteer" : "busySendWait") }))}
                    disabled={!loaded}
                    onChange={(v) => void save((s) => withBusySend(s, v))}
                    testId="settings-busy-send"
                />
                <SelectSetting
                    label={t("queuedMessages")}
                    hint={t("queuedMessagesHint")}
                    value={session.queueDrain}
                    options={choices(QUEUE_DRAIN_MODES, DRAIN_LABEL)}
                    disabled={!loaded}
                    onChange={(v) => void save((s) => withSessionSetting(s, "queueDrain", v))}
                    testId="settings-queue-drain"
                />
                <SelectSetting
                    label={t("queueDelivery")}
                    hint={t("queueDeliveryHint")}
                    value={session.queueTiming}
                    options={choices(QUEUE_TIMINGS, TIMING_LABEL)}
                    disabled={!loaded}
                    onChange={(v) => void save((s) => withSessionSetting(s, "queueTiming", v))}
                    testId="settings-queue-timing"
                />
            </SettingsSection>
            <SaveError error={error} />
        </SettingsPage>
    );
}
