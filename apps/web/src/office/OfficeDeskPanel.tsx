// Right-hand side panel for configuring a Hive desk: its chair, and which bookmarked project's agents sit there
// (or any agent without a desk of its own). Every pick applies right away.

import { useEffect, useMemo } from "react";
import { Link } from "react-router";

import { t } from "@/i18n";
import { machineList } from "@/sessions/newSessionModel";
import { projectsOf } from "@/sessions/projectsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { loadMachines, useStore } from "@/store/store";
import { AgentMark } from "@/ui/AgentMark";
import { IconClose, IconFolder, IconPlus, IconTrash } from "@/ui/icons";
import { CHAIR_LABEL, deskProjectChoices, deskSummary, ITEM_LABEL, parseDeskTarget } from "./deskConfigModel";
import { CHAIR_KINDS, chairOf, type ChairKind, type Item } from "./officeModel";

export type SeatedAgentInfo = {
    id: string;
    title: string;
    harness: string;
    working: boolean;
    needsYou: boolean;
};

type Props = {
    desk: Item;
    mode: "view" | "edit";
    saving?: boolean;
    seated?: SeatedAgentInfo | null;
    onApply: (project: string | null) => void;
    onChair?: (chair: ChairKind | null) => void;
    onRemove?: () => void;
    onClose: () => void;
};

/** Right-hand card for configuring a selected desk in The Hive. */
export function OfficeDeskPanel({ desk, mode, saving = false, seated = null, onApply, onChair, onRemove, onClose }: Props) {
    const machineRows = useStore((s) => s.machines);
    const { settings } = useAccountSettings();

    const machines = useMemo(() => machineList(machineRows ?? []), [machineRows]);
    const projects = useMemo(() => (settings ? projectsOf(settings) : []), [settings]);
    const choices = useMemo(() => deskProjectChoices(projects, desk.project, machines), [projects, desk.project, machines]);
    const summary = useMemo(() => deskSummary(desk.project, machines), [desk.project, machines]);
    const savedTarget = parseDeskTarget(desk.project);
    const current = desk.project ?? null;

    useEffect(() => {
        if (machineRows === null) void loadMachines().catch(() => undefined);
    }, [machineRows]);

    const pick = (project: string | null) => {
        if (saving || project === current) return;
        onApply(project);
    };

    const activeChair = chairOf(desk);

    return (
        <aside className="side-panel office-desk-panel" data-testid="office-desk-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <IconFolder size={16} />
                    <span>{t(ITEM_LABEL[desk.kind])}</span>
                    {summary && <span className="office-desk-sub">{summary.folder}</span>}
                </h2>
                <button type="button" className="icon-btn" aria-label={t("close")} title={t("close")} onClick={onClose} data-testid="office-desk-close">
                    <IconClose size={16} />
                </button>
            </div>
            <div className="panel-body office-desk-body">
                {seated && (
                    <div className="office-desk-section">
                        <div className="office-desk-label">{t("officeDeskWorking")}</div>
                        <Link to={`/s/${seated.id}`} className="office-desk-seated" data-testid="office-desk-seated">
                            <AgentMark agent={seated.harness} size={16} />
                            <span className="office-desk-seated-title">{seated.title}</span>
                            <span className="dot" data-status={seated.needsYou ? "needs-you" : seated.working ? "working" : "online"} />
                        </Link>
                    </div>
                )}

                <div className="field">
                    <span>{t("officeDeskProject")}</span>
                    <p className="hint office-desk-hint">{t("officeDeskHint")}</p>
                    <div className="choice-row" role="radiogroup" aria-label={t("officeDeskProject")}>
                        <button type="button" role="radio" aria-checked={current === null} disabled={saving} className="choice" onClick={() => pick(null)} data-testid="office-desk-mode-any">
                            {t("officeDeskAny")}
                        </button>
                        {choices.map((c) => (
                            <button
                                key={c.key}
                                type="button"
                                role="radio"
                                aria-checked={current === c.key}
                                disabled={saving}
                                className="choice"
                                onClick={() => pick(c.key)}
                                title={c.path}
                                data-testid={`office-desk-project-${c.key}`}
                            >
                                <span>{c.name}</span>
                                {c.host && <span className="office-desk-chip-meta">{c.host}</span>}
                            </button>
                        ))}
                    </div>
                    {current === null && <p className="hint">{t("officeDeskAnyHint")}</p>}
                    {projects.length === 0 && <p className="hint" data-testid="office-desk-no-projects">{t("officeDeskNoProjects")}</p>}
                </div>

                {onChair && (
                    <div className="field">
                        <span>{t("officeDeskChair")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("officeDeskChair")}>
                            <button
                                type="button"
                                role="radio"
                                aria-checked={activeChair === null}
                                disabled={saving}
                                className="choice"
                                onClick={() => onChair(null)}
                                data-testid="office-desk-chair-none"
                            >
                                {t("officeChairNone")}
                            </button>
                            {CHAIR_KINDS.map((ch) => (
                                <button
                                    key={ch}
                                    type="button"
                                    role="radio"
                                    aria-checked={ch === activeChair}
                                    disabled={saving}
                                    className="choice"
                                    onClick={() => onChair(ch)}
                                    data-testid={`office-desk-chair-${ch}`}
                                >
                                    {t(CHAIR_LABEL[ch])}
                                </button>
                            ))}
                        </div>
                        {activeChair === null && <p className="hint">{t("officeDeskNoChairHint")}</p>}
                    </div>
                )}

                <div className="office-desk-foot">
                    {mode === "view" && savedTarget && (
                        <Link to={`/new?machine=${encodeURIComponent(savedTarget.machineId)}&folder=${encodeURIComponent(savedTarget.path)}`} className="btn" data-testid="office-desk-new-session">
                            <IconPlus size={15} />
                            {t("officeDeskNewSession")}
                        </Link>
                    )}
                    {mode === "edit" && onRemove && (
                        <button type="button" className="btn office-desk-remove" onClick={onRemove} data-testid="office-desk-remove">
                            <IconTrash size={15} />
                            {t("officeRemove")}
                        </button>
                    )}
                </div>
            </div>
        </aside>
    );
}

/** The panel with nothing selected: it stays out so the room doesn't jump, and says what to click. */
export function OfficeEmptyPanel({ onClose }: { onClose: () => void }) {
    return (
        <aside className="side-panel office-desk-panel" data-testid="office-empty-panel" onPointerDown={(e) => e.stopPropagation()}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <span>{t("officePanelTitle")}</span>
                </h2>
                <button type="button" className="icon-btn" aria-label={t("close")} title={t("close")} onClick={onClose} data-testid="office-panel-close">
                    <IconClose size={16} />
                </button>
            </div>
            <div className="panel-body office-desk-body">
                <p className="hint office-desk-empty">{t("officePanelEmpty")}</p>
            </div>
        </aside>
    );
}
