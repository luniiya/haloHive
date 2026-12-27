import { useState } from "react";

import { t, type MessageKey } from "@/i18n";
import { PERMISSION_MODES, withAgentMode, withConfigOption, withModel, withPermissionMode, type PermissionMode, type SessionControls as Controls } from "@/sessions/controlsModel";
import { patchMetadata } from "@/store/store";
import { IconBolt, IconGauge, IconShield } from "./icons";
import { ModelPicker } from "./ModelPicker";
import { OptionPicker } from "./OptionPicker";

const MODE_LABEL: Record<PermissionMode, MessageKey> = {
    default: "modeDefault",
    acceptEdits: "modeAcceptEdits",
    plan: "modePlan",
    "read-only": "modeReadOnly",
    "safe-yolo": "modeAuto",
    yolo: "modeYolo",
    bypassPermissions: "modeYolo",
};

export const modeLabel = (m: PermissionMode) => t(MODE_LABEL[m]);

function configIcon(id: string) {
    if (id === "speed") return <IconBolt size={13} className="chip-icon" />;
    return <IconGauge size={13} className="chip-icon" />;
}

/** The error lands at the end of a strip that may be scrolled: bring it into view. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest", inline: "end" });

/** Mode, model and effort chips under the composer. A change is written to session metadata and applies from the next message. */
export function SessionControls({ sessionId, controls, disabled, agent }: { sessionId: string; controls: Controls; disabled?: boolean; /** session flavor, for the logo on the model chip */ agent?: string | null }) {
    const [failed, setFailed] = useState(false);

    const write = (change: Parameters<typeof patchMetadata>[1]) => {
        setFailed(false);
        patchMetadata(sessionId, change).catch(() => setFailed(true));
    };

    const modes: PermissionMode[] = PERMISSION_MODES.includes(controls.permissionMode as (typeof PERMISSION_MODES)[number])
        ? [...PERMISSION_MODES]
        : [...PERMISSION_MODES, controls.permissionMode];

    return (
        <>
            <OptionPicker
                title={t("permissionMode")}
                value={controls.permissionMode}
                options={modes.map((m) => ({ value: m, label: modeLabel(m) }))}
                icon={<IconShield className="chip-icon" />}
                dataMode={controls.permissionMode}
                testId="mode-chip"
                disabled={disabled}
                onPick={(mode) => write((m) => withPermissionMode(m, mode as PermissionMode, Date.now()))}
            />
            {controls.agentModes.length > 0 && (
                <OptionPicker
                    title={t("agentMode")}
                    value={controls.agentModeId ?? ""}
                    options={controls.agentModes.map((m) => ({ value: m.id, label: m.name, description: m.description }))}
                    testId="agent-mode-chip"
                    disabled={disabled}
                    onPick={(id) => write((m) => withAgentMode(m, id, Date.now()))}
                />
            )}
            {controls.models.length > 0 && <ModelPicker models={controls.models} modelId={controls.modelId} agent={agent} disabled={disabled} onPick={(id) => write((m) => withModel(m, id, Date.now()))} />}
            {controls.configOptions.map((opt) => (
                <OptionPicker
                    key={opt.id}
                    title={opt.name}
                    value={opt.value}
                    options={opt.options.map((o) => ({ value: o.value, label: o.name, description: o.description }))}
                    icon={configIcon(opt.id)}
                    testId={`config-chip-${opt.id}`}
                    disabled={disabled}
                    onPick={(val) => write((m) => withConfigOption(m, opt.id, val, Date.now()))}
                />
            ))}
            {failed && <span className="chip-error" ref={reveal}>{t("controlFailed")}</span>}
        </>
    );
}
