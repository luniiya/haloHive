// Pure logic for the Hive build bar's 2xN category selector: filtering previewable cards,
// cycling to a random different preview item from a category, computing crisp pixel zoom,
// and rendering mini-room thumbnails for UI style previews.

import type { MessageKey } from "@/i18n";
import { FLOOR_REST, FLOOR_WORK, TILE, VOID, type ChairKind, type CounterFinish, type ItemKind, type Tile } from "./officeModel";
import { Painter } from "./paint";
import type { StyleKit } from "./styles/types";

export type BuildCard = { tile: Tile } | { item: ItemKind; finish?: CounterFinish } | { chair: ChairKind | null } | { style: string };

export const OFFICE_STYLE_LABEL: Record<string, MessageKey> = {
    pastel: "officeStylePastel",
    "pixel-agents": "officeStylePixelAgents",
};

/** Stable thumbnail key matching OfficeEditBar's sprite cache. */
export const cardThumbKey = (card: BuildCard): string =>
    "tile" in card ? `t${card.tile}` : "style" in card ? `s:${card.style}` : "chair" in card ? (card.chair ? `c:${card.chair}` : "c:none") : card.finish ? `${card.item}:${card.finish}` : card.item;

/** Cards in a category that have a real sprite preview (skips the VOID erase and remove-chair tools). */
export function previewableCards(cards: readonly BuildCard[]): BuildCard[] {
    return cards.filter((c) => !("tile" in c && c.tile === VOID) && !("chair" in c && c.chair === null));
}

/** Picks a random index in `[0, count)` different from `current` when `count > 1`. */
export function pickNextPreview(current: number, count: number, rand: () => number = Math.random): number {
    if (count <= 1) return 0;
    const clamped = Math.max(0, Math.min(count - 1, current));
    const offset = Math.floor(Math.max(0, Math.min(0.999999, rand())) * (count - 1));
    return (clamped + 1 + offset) % count;
}

/** Integer pixel zoom that keeps a sprite crisp inside a preview box (`maxW` x `maxH`), capped at `maxZoom`. */
export function previewZoom(w: number, h: number, maxW: number, maxH: number, maxZoom = 2): number {
    if (w <= 0 || h <= 0) return 1;
    return Math.max(1, Math.min(maxZoom, Math.floor(maxW / w), Math.floor(maxH / h)));
}

/** Renders a 64x48 (4x3 tiles) pixel-art mini room from a style's real kit for the Style picker preview. */
export function renderStylePreview(kit: StyleKit): { src: string; w: number; h: number } {
    const w = 4 * TILE;
    const h = 3 * TILE;
    const p = new Painter(w, h);
    const wall = kit.wall(10, true);
    for (let c = 0; c < 4; c++) p.image(wall.img, c * TILE, 2 * TILE - wall.h);
    for (let c = 0; c < 4; c++) p.image(kit.floor(c === 3 ? FLOOR_REST : FLOOR_WORK, c, 2).img, c * TILE, 2 * TILE);
    const drawItem = (kind: ItemKind, col: number, bottomRow: number) => {
        const sp = kit.item({ id: `preview-${kind}`, kind, col, row: 0, ...(kind === "desk" ? { chair: "swivel" as const } : {}) });
        if (!sp) return;
        const bottom = bottomRow * TILE;
        if (sp.back) p.image(sp.back.img, col * TILE + (sp.back.dx ?? 0), bottom - sp.back.h + (sp.back.dy ?? 0));
        p.image(sp.img, col * TILE + (sp.dx ?? 0), bottom - sp.h + (sp.dy ?? 0));
    };
    drawItem("window", 0, 2);
    drawItem("clock", 3, 2);
    drawItem("plant", 0, 3);
    drawItem("desk", 1, 3);
    drawItem("bin", 3, 3);
    const done = p.done();
    return { src: done.img.toDataURL(), w: done.w, h: done.h };
}
