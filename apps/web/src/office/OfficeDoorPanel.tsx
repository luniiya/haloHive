// Right-hand side panel for a Hive door or elevator: inspect whether it is the office's entry door
// (where agents enter and leave) and switch the entrance to it, or remove extra doors in edit mode.

import { t } from "@/i18n";
import { IconCheck, IconClose, IconSignOut, IconTrash } from "@/ui/icons";
import type { Item } from "./officeModel";

type Props = {
    door: Item;
    isEntry: boolean;
    mode: "view" | "edit";
    saving?: boolean;
    canRemove?: boolean;
    onSetEntry: () => void;
    onRemove?: () => void;
    onClose: () => void;
};

/** Right-hand card for configuring a selected door or elevator in The Hive. */
export function OfficeDoorPanel({ door, isEntry, mode, saving = false, canRemove = false, onSetEntry, onRemove, onClose }: Props) {
    const title = t(door.kind === "elevator" ? "officeItemElevator" : "officeItemDoor");

    return (
        <aside className="side-panel office-desk-panel" data-testid="office-door-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <IconSignOut size={16} />
                    <span>{title}</span>
                    {isEntry && <span className="office-desk-sub">{t("officeEntryDoor")}</span>}
                </h2>
                <button type="button" className="icon-btn" aria-label={t("close")} title={t("close")} onClick={onClose} data-testid="office-door-close">
                    <IconClose size={16} />
                </button>
            </div>
            <div className="panel-body office-desk-body">
                <div className="field">
                    <span>{t("officeEntryDoor")}</span>
                    <p className="hint office-desk-hint">{isEntry ? t("officeEntryDoorHint") : t("officeEntryDoorOtherHint")}</p>
                    {isEntry ? (
                        <div className="office-door-badge" data-testid="office-door-is-entry">
                            <IconCheck size={15} />
                            <span>{t("officeEntryDoorActive")}</span>
                        </div>
                    ) : (
                        <button type="button" className="btn btn-primary" disabled={saving} onClick={onSetEntry} data-testid="office-door-set-entry">
                            {t("officeEntryDoorSet")}
                        </button>
                    )}
                </div>

                {mode === "edit" && canRemove && onRemove && (
                    <div className="office-desk-foot">
                        <button type="button" className="btn office-desk-remove" onClick={onRemove} data-testid="office-door-remove">
                            <IconTrash size={15} />
                            {t("officeRemove")}
                        </button>
                    </div>
                )}
            </div>
        </aside>
    );
}
