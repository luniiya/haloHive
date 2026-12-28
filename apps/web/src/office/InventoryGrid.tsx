// The slots in an agent's card: what it has collected, and which one it carries around the office.

import { t } from "@/i18n";
import { COLLECTIBLE_ART, COLLECTIBLE_INK, pixelRuns } from "./inventoryArt";
import { COLLECTIBLE_LABEL, COLLECTIBLES, type Bag, type Collectible } from "./inventoryModel";

/** Screen pixels per art pixel. */
const ZOOM = 3;

function PixelIcon({ item }: { item: Collectible }) {
    const map = COLLECTIBLE_ART[item];
    const w = map[0]!.length;
    return (
        <svg width={w * ZOOM} height={map.length * ZOOM} viewBox={`0 0 ${w} ${map.length}`} shapeRendering="crispEdges" aria-hidden>
            {pixelRuns(map).map((r) => (
                <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={COLLECTIBLE_INK[r.ink]} />
            ))}
        </svg>
    );
}

export function InventoryGrid({ bag, onToggle }: { bag: Bag; onToggle: (item: Collectible) => void }) {
    return (
        <section className="inventory" aria-label={t("inventoryTitle")} data-testid="agent-inventory">
            <h3>{t("inventoryTitle")}</h3>
            <div className="inventory-grid">
                {COLLECTIBLES.map((item) => {
                    const count = bag.counts[item] ?? 0;
                    const held = bag.held === item;
                    return (
                        <button
                            key={item}
                            type="button"
                            className="inventory-slot"
                            aria-pressed={held}
                            disabled={!count}
                            title={t(!count ? "inventoryMissing" : held ? "inventoryPutAway" : "inventoryEquip")}
                            onClick={() => onToggle(item)}
                            data-testid={`inventory-${item}`}
                        >
                            <span className="inventory-icon">
                                <PixelIcon item={item} />
                            </span>
                            <span className="inventory-name">{t(COLLECTIBLE_LABEL[item])}</span>
                            {count > 0 && <span className="inventory-count">×{count}</span>}
                        </button>
                    );
                })}
            </div>
            <p className="inventory-hint">{bag.held ? t("inventoryEquipped").replace("{item}", t(COLLECTIBLE_LABEL[bag.held])) : t("inventoryHint")}</p>
        </section>
    );
}
