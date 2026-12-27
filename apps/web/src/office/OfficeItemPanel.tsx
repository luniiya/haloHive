// Right-hand side panel for any other selected Hive item (sofa, plant, shelf, ...): what it is, how much room it
// takes and where it goes, and in edit mode a way to remove it.

import { t } from "@/i18n";
import { IconClose, IconRotate, IconTrash } from "@/ui/icons";
import { FINISH_LABEL, ITEM_LABEL } from "./deskConfigModel";
import { COUNTER_FINISHES, finishOf, sizeOf, type CounterFinish, type Item } from "./officeModel";

/** `name`: what an office pack calls its own piece. */
type Props = { item: Item; name?: string; mode: "view" | "edit"; onRemove?: () => void; onRotate?: () => void; onFinish?: (finish: CounterFinish) => void; onClose: () => void };

/** Right-hand card for a selected piece of furniture or decor in The Hive. */
export function OfficeItemPanel({ item, name, mode, onRemove, onRotate, onFinish, onClose }: Props) {
    const size = sizeOf(item);
    return (
        <aside className="side-panel office-desk-panel" data-testid="office-item-panel" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
                <h2 className="panel-title">
                    <span>{name ?? t(ITEM_LABEL[item.kind])}</span>
                </h2>
                <button type="button" className="icon-btn" aria-label={t("close")} title={t("close")} onClick={onClose} data-testid="office-item-close">
                    <IconClose size={16} />
                </button>
            </div>
            <div className="panel-body office-desk-body">
                <dl className="office-item-facts">
                    <dt>{t("officeItemSize")}</dt>
                    <dd data-testid="office-item-size">{t("officeItemTiles").replace("{w}", String(size.w)).replace("{h}", String(size.h))}</dd>
                    <dt>{t("officeItemGoesOn")}</dt>
                    <dd>{t(size.onWall ? "officeItemOnWall" : size.onCounter ? "officeItemOnCounter" : "officeItemOnFloor")}</dd>
                </dl>
                {mode === "edit" && onFinish && item.kind === "counter" && (
                    <div className="field">
                        <span>{t("officeFinish")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("officeFinish")}>
                            {COUNTER_FINISHES.map((f) => (
                                <button key={f} type="button" role="radio" aria-checked={f === finishOf(item)} className="choice" onClick={() => onFinish(f)} data-testid={`office-item-finish-${f}`}>
                                    {t(FINISH_LABEL[f])}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {mode === "edit" && <p className="hint office-desk-hint">{t("officeItemEditHint")}</p>}
                {mode === "edit" && (onRemove || onRotate) && (
                    <div className="office-desk-foot">
                        {onRotate && (
                            <button type="button" className="btn" onClick={onRotate} title={t("officeRotateHint")} data-testid="office-item-rotate">
                                <IconRotate size={15} />
                                {t("officeRotate")}
                            </button>
                        )}
                        {onRemove && (
                        <button type="button" className="btn office-desk-remove" onClick={onRemove} data-testid="office-item-remove">
                            <IconTrash size={15} />
                            {t("officeRemove")}
                        </button>
                        )}
                    </div>
                )}
            </div>
        </aside>
    );
}
