import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { RpcCallError } from "@/api/socket";
import { locale, t, type MessageKey } from "@/i18n";
import {
    BACKFILL,
    CONTENT_KEYS,
    COVERAGE,
    EMBEDDINGS,
    INDEX_MODES,
    MEMORY_RPC,
    METHOD_NOT_AVAILABLE,
    memoryStatus,
    memoryView,
    parseCount,
    withMemoryChange,
    type ContentKey,
    type Coverage,
    type Embeddings,
    type MemoryChange,
} from "@/sessions/memorySettingsModel";
import { machineList } from "@/sessions/newSessionModel";
import { relativeTime } from "@/sessions/sessionModel";
import { formatBytes } from "@/sessions/workspaceModel";
import { machineCall } from "@/store/store";
import { IconBack } from "./icons";
import { useMachines } from "./MachinesScreen";
import { BlurSaveText, SelectSetting, SwitchSetting } from "./SettingControls";

const INDEX_LABEL = { hints: "memIndexHints", deep: "memIndexDeep" } as const satisfies Record<(typeof INDEX_MODES)[number], MessageKey>;
const BACKFILL_LABEL = { new_only: "memBackfillNew", last_30_days: "memBackfill30", all_history: "memBackfillAll" } as const satisfies Record<(typeof BACKFILL)[number], MessageKey>;
const COVERAGE_LABEL = { full: "memCoverFull", latest_days: "memCoverDays", latest_messages: "memCoverMessages", since_enabled: "memCoverSince" } as const satisfies Record<Coverage, MessageKey>;
const CONTENT_LABEL = {
    includeUserMessages: "memIncUser",
    includeAssistantMessages: "memIncAssistant",
    includeReasoning: "memIncReasoning",
    includeToolSummaries: "memIncToolSummaries",
    includeToolOutputs: "memIncToolOutputs",
} as const satisfies Record<ContentKey, MessageKey>;
const EMB_LABEL = { disabled: "optOff", balanced: "memEmbBalanced", long_context: "memEmbLong", quality: "memEmbQuality", custom: "memEmbCustom" } as const satisfies Record<Embeddings, MessageKey>;

type Load = { kind: "loading" } | { kind: "ready"; raw: unknown; status: unknown } | { kind: "offline" } | { kind: "unsupported" } | { kind: "error" };

/** Memory search for one machine: whether it indexes past sessions, what goes in, and how much disk it may use. */
export function MemorySettingsScreen() {
    const { rows } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [machineId, setMachineId] = useState("");
    const [load, setLoad] = useState<Load>({ kind: "loading" });
    const [saveFailed, setSaveFailed] = useState(false);
    const machine = machines.find((m) => m.id === machineId) ?? machines.find((m) => m.online) ?? machines[0] ?? null;

    const fetchAll = useCallback(async (id: string) => {
        try {
            const [raw, status] = await Promise.all([machineCall(id, MEMORY_RPC.get, {}), machineCall(id, MEMORY_RPC.status, {}).catch(() => null)]);
            return { kind: "ready", raw, status } as const;
        } catch (e) {
            const code = e instanceof RpcCallError ? e.code : undefined;
            return code === METHOD_NOT_AVAILABLE ? ({ kind: "unsupported" } as const) : code === "offline" ? ({ kind: "offline" } as const) : ({ kind: "error" } as const);
        }
    }, []);

    const id = machine?.id ?? null;
    const online = machine?.online ?? false;
    useEffect(() => {
        if (!id) return;
        if (!online) return setLoad({ kind: "offline" });
        let live = true;
        setLoad({ kind: "loading" });
        void fetchAll(id).then((r) => live && setLoad(r));
        return () => {
            live = false;
        };
    }, [id, online, fetchAll]);

    const change = async (c: MemoryChange) => {
        if (!id || load.kind !== "ready") return;
        setSaveFailed(false);
        try {
            const raw = await machineCall(id, MEMORY_RPC.set, withMemoryChange(load.raw, c));
            const status = await machineCall(id, MEMORY_RPC.status, {}).catch(() => load.status);
            setLoad({ kind: "ready", raw, status });
        } catch {
            setSaveFailed(true);
        }
    };

    const ready = load.kind === "ready";
    const v = memoryView(ready ? load.raw : null);
    const status = ready ? memoryStatus(load.status) : null;
    const off = !ready || !v.enabled;

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("memoryTitle")}</h1>
                    <p className="dialog-hint">{t("memoryHint")}</p>
                    {machines.length === 0 ? (
                        <p className="dialog-hint">{t("memNoMachine")}</p>
                    ) : (
                        <section className="settings-section">
                            <SelectSetting
                                label={t("memMachine")}
                                hint={t("memMachineHint")}
                                value={machine?.id ?? ""}
                                options={machines.map((m) => ({ value: m.id, label: m.online ? m.host : `${m.host} (${t("offline")})` }))}
                                onChange={setMachineId}
                                testId="mem-machine"
                            />
                            {load.kind !== "ready" && (
                                <p className="dialog-hint" data-testid="mem-state">
                                    {t(load.kind === "loading" ? "loading" : load.kind === "offline" ? "memOffline" : load.kind === "unsupported" ? "memUnsupported" : "errGeneric")}
                                </p>
                            )}
                        </section>
                    )}

                    {ready && (
                        <>
                            <section className="settings-section">
                                <SwitchSetting label={t("memEnabled")} hint={t("memEnabledHint")} checked={v.enabled} onChange={(on) => void change({ enabled: on })} testId="mem-enabled" />
                                {status && v.enabled && (
                                    <p className="dialog-hint" data-testid="mem-status">
                                        {[
                                            `${t("memSessions")} ${status.sessions}`,
                                            status.queued ? `${t("memQueued")} ${status.queued}` : null,
                                            status.failed ? `${t("memFailed")} ${status.failed}` : null,
                                            formatBytes(status.bytes),
                                            status.lastIndexedAt ? `${t("memLastIndexed")} ${relativeTime(status.lastIndexedAt, Date.now(), locale)}` : null,
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </p>
                                )}
                                <SelectSetting
                                    label={t("memIndexMode")}
                                    hint={t(v.indexMode === "deep" ? "memIndexDeepHint" : "memIndexHintsHint")}
                                    value={v.indexMode}
                                    options={INDEX_MODES.map((m) => ({ value: m, label: t(INDEX_LABEL[m]) }))}
                                    disabled={off}
                                    onChange={(m) => void change({ indexMode: m })}
                                    testId="mem-index"
                                />
                                <SelectSetting
                                    label={t("memBackfill")}
                                    hint={t("memBackfillHint")}
                                    value={v.backfill}
                                    options={BACKFILL.map((b) => ({ value: b, label: t(BACKFILL_LABEL[b]) }))}
                                    disabled={off}
                                    onChange={(b) => void change({ backfill: b })}
                                    testId="mem-backfill"
                                />
                                <SelectSetting
                                    label={t("memCoverage")}
                                    hint={t("memCoverageHint")}
                                    value={v.coverage}
                                    options={COVERAGE.map((c) => ({ value: c, label: t(COVERAGE_LABEL[c]) }))}
                                    disabled={off}
                                    onChange={(c) => void change({ coverage: c })}
                                    testId="mem-coverage"
                                >
                                    {(v.coverage === "latest_days" || v.coverage === "latest_messages") && (
                                        <BlurSaveText
                                            singleLine
                                            maxLength={7}
                                            label={t(v.coverage === "latest_days" ? "memCoverDaysCount" : "memCoverMessagesCount")}
                                            placeholder={t(v.coverage === "latest_days" ? "memCoverDaysCount" : "memCoverMessagesCount")}
                                            value={String(v.coverage === "latest_days" ? v.coverageDays : v.coverageMessages)}
                                            disabled={off}
                                            onSave={(text) => {
                                                const n = parseCount(text);
                                                if (n !== null) void change(v.coverage === "latest_days" ? { coverage: "latest_days", days: n } : { coverage: "latest_messages", messages: n });
                                            }}
                                            testId="mem-coverage-count"
                                        />
                                    )}
                                </SelectSetting>
                            </section>

                            <section className="settings-section">
                                <h2>{t("memContent")}</h2>
                                {CONTENT_KEYS.map((k) => (
                                    <SwitchSetting key={k} label={t(CONTENT_LABEL[k])} checked={v.content[k]} disabled={off} onChange={(on) => void change({ content: k, on })} testId={`mem-${k}`} />
                                ))}
                            </section>

                            <section className="settings-section">
                                <h2>{t("memSearchSection")}</h2>
                                <SelectSetting
                                    label={t("memEmbeddings")}
                                    hint={t(v.embeddings === "custom" ? "memEmbCustomHint" : "memEmbeddingsHint")}
                                    value={v.embeddings}
                                    options={EMBEDDINGS.filter((e) => e !== "custom" || v.embeddings === "custom").map((e) => ({ value: e, label: t(EMB_LABEL[e]) }))}
                                    disabled={off}
                                    onChange={(e) => e !== "custom" && void change({ embeddings: e })}
                                    testId="mem-embeddings"
                                />
                                {(["light", "deep"] as const).map((b) => (
                                    <div className="setting" key={b}>
                                        <div className="text">
                                            <div className="label">{t(b === "light" ? "memBudgetLight" : "memBudgetDeep")}</div>
                                            <div className="desc">{t("memBudgetHint")}</div>
                                        </div>
                                        <BlurSaveText
                                            singleLine
                                            maxLength={7}
                                            label={t(b === "light" ? "memBudgetLight" : "memBudgetDeep")}
                                            placeholder="MB"
                                            value={String(b === "light" ? v.budgetLightMb : v.budgetDeepMb)}
                                            disabled={off}
                                            onSave={(text) => {
                                                const n = parseCount(text);
                                                if (n !== null) void change({ budget: b, mb: n });
                                            }}
                                            testId={`mem-budget-${b}`}
                                        />
                                    </div>
                                ))}
                                <SwitchSetting
                                    label={t("memDeleteOnDisable")}
                                    hint={t("memDeleteOnDisableHint")}
                                    checked={v.deleteOnDisable}
                                    onChange={(on) => void change({ deleteOnDisable: on })}
                                    testId="mem-delete-on-disable"
                                />
                            </section>
                        </>
                    )}
                    {saveFailed && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
        </>
    );
}
