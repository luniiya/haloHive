// The layout editor's build panel, docked at the bottom: a top strip (move, the selected item, undo,
// reset, cancel, save), a 2xN category preview grid on the left, and the selected category's placeable
// cards on the right. Picking a card arms it; picking it again goes back to moving things.

import { useEffect, useMemo, useRef, useState } from "react";

import { t, type MessageKey } from "@/i18n";
import { IconExport, IconImport, IconRewind, IconTrash } from "@/ui/icons";
import { CHAIR_LABEL, FINISH_LABEL, ITEM_LABEL } from "./deskConfigModel";
import { cardThumbKey, pickNextPreview, previewableCards, previewZoom, renderStylePreview, type BuildCard } from "./editBarModel";
import { canRemoveItem, removeItem, type Problem } from "./editorModel";
import { downloadJson, layoutFileName, layoutFileText, readLayoutFile } from "./layoutFileModel";
import { CHAIR_KINDS, COUNTER_FINISHES, defaultLayout, FLOOR_KITCHEN, FLOOR_REST, FLOOR_WORK, GLASS_WALL, layerOf, VOID, WALL, type ChairKind, type CounterFinish, type Item, type ItemKind, type Layout, type Tile } from "./officeModel";
import { isAuraLamp } from "./lightsModel";
import { OfficePacksDialog } from "./OfficePacksDialog";
import { getOfficePack, officeFor, packName, useOfficePacks } from "./packs";
import type { OfficePack, ResolvedOffice } from "./packs/types";
import { Painter, type Sprite } from "./paint";
import type { ItemSprite, Scheme, StyleKit } from "./styles/types";

export type Tool = { kind: "move" } | { kind: "paint"; tile: Tile } | { kind: "place"; item: ItemKind; finish?: CounterFinish; skin?: string } | { kind: "chair"; chair: ChairKind | null };

const TILE_LABEL: Record<Tile, MessageKey> = { [VOID]: "officeToolErase", [WALL]: "officeToolWall", [GLASS_WALL]: "officeToolGlass", [FLOOR_WORK]: "officeToolWork", [FLOOR_REST]: "officeToolRest", [FLOOR_KITCHEN]: "officeToolKitchen" };

type Category = { id: string; label: MessageKey; cards: BuildCard[] };
const CATEGORIES: Category[] = [
    { id: "floors", label: "officeCatFloors", cards: [{ tile: FLOOR_WORK }, { tile: FLOOR_REST }, { tile: FLOOR_KITCHEN }, { tile: VOID }] },
    { id: "walls", label: "officeCatWalls", cards: [{ tile: WALL }, { tile: GLASS_WALL }, { item: "partition" }, { item: "door" }, { item: "elevator" }, { item: "window" }, { tile: VOID }] },
    {
        id: "work",
        label: "officeCatWork",
        cards: [
            { item: "desk" },
            { item: "itDesk" },
            { item: "studyDesk" },
            { item: "researchDesk" },
            { item: "commsDesk" },
            { item: "analystDesk" },
            { item: "securityDesk" },
            { item: "tradingDesk" },
            { item: "videoDesk" },
            { item: "executiveDesk" },
            { item: "ceo_desk" },
            { item: "board" },
            { item: "shelf" },
            { item: "bin" },
        ],
    },
    { id: "chairs", label: "officeCatChairs", cards: [...CHAIR_KINDS.map((chair) => ({ chair })), { chair: null }] },
    { id: "lounge", label: "officeCatLounge", cards: [{ item: "sofa" }, { item: "cushion" }, { item: "table" }, { item: "printer" }, { item: "aquarium" }, { item: "rack" }] },
    { id: "kitchen", label: "officeCatKitchen", cards: [...COUNTER_FINISHES.map((finish) => ({ item: "counter" as const, finish })), { item: "snackTable" }, { item: "espresso" }, { item: "coffee" }, { item: "boba" }, { item: "microwave" }, { item: "toaster" }, { item: "pastries" }, { item: "mugs" }, { item: "fridge" }, { item: "vending" }] },
    { id: "fun", label: "officeCatFun", cards: [{ item: "tv" }, { item: "pingpong" }, { item: "treadmill" }, { item: "weights" }, { item: "arcade" }] },
    { id: "decor", label: "officeCatDecor", cards: [{ item: "plant" }, { item: "tallPlant" }, { item: "painting" }, { item: "clock" }, { item: "centerpiece" }] },
    { id: "lights", label: "officeCatLights", cards: [{ item: "lamp" }, { item: "lavaLamp" }, { item: "mushroomLamp" }, { item: "moonLamp" }, { item: "lantern" }, { item: "starLamp" }, { item: "plasma_orb" }, { item: "sunset_lamp" }, { item: "crystal_obelisk" }, { item: "neon_pillar" }, { item: "jellyfish_lamp" }] },
];

const PREVIEW_CYCLE_MS = 1100;

const cardTool = (c: Exclude<BuildCard, { style: string }>): Tool =>
    "tile" in c ? { kind: "paint", tile: c.tile } : "chair" in c ? { kind: "chair", chair: c.chair } : { kind: "place", item: c.item, finish: c.finish, skin: c.skin };
const sameTool = (a: Tool, b: Tool) =>
    a.kind === "paint" && b.kind === "paint"
        ? a.tile === b.tile
        : a.kind === "place" && b.kind === "place"
          ? a.item === b.item && a.finish === b.finish && a.skin === b.skin
          : a.kind === "chair" && b.kind === "chair"
            ? a.chair === b.chair
            : a.kind === b.kind;

type Thumb = { src: string; w: number; h: number };
const stylePreviews = new WeakMap<ResolvedOffice, Partial<Record<Scheme, Thumb>>>();

/** Mini-room previews of every office in the current light/dark scheme, each shown as soon as its art is there. */
function useStylePreviews(offices: readonly ResolvedOffice[], scheme: Scheme): Map<string, Thumb> {
    const [, redraw] = useState(0);
    useEffect(() => {
        let live = true;
        for (const office of offices) {
            if (stylePreviews.get(office)?.[scheme]) continue;
            office.load(scheme).then(
                (kit) => {
                    stylePreviews.set(office, { ...stylePreviews.get(office), [scheme]: renderStylePreview(kit) });
                    if (live) redraw((n) => n + 1);
                },
                () => undefined, // no picture, but it can still be picked
            );
        }
        return () => void (live = false);
    }, [offices, scheme]);
    return new Map(offices.flatMap((o): [string, Thumb][] => (stylePreviews.get(o)?.[scheme] ? [[cardThumbKey({ style: o.id }), stylePreviews.get(o)![scheme]!]] : [])));
}

/** A sprite with its live light painted in: without it, a card would show these lamps switched off. */
function switchedOn(sp: Sprite, overlay: NonNullable<ItemSprite["overlay"]>): Sprite {
    const p = new Painter(sp.w, sp.h).image(sp.img);
    overlay(p.g, 0, 0, 0, "empty");
    return p.done();
}

/** Pictures of the floors and furniture, cut from the style's own sprites. */
function useThumbs(kit: StyleKit | null, catalog: ResolvedOffice["catalog"]) {
    return useMemo(() => {
        if (!kit) return null;
        const out = new Map<string, { src: string; w: number; h: number }>();
        const add = (key: string, sp: { img: HTMLCanvasElement; w: number; h: number }) => out.set(key, { src: sp.img.toDataURL(), w: sp.w, h: sp.h });
        for (const f of [FLOOR_WORK, FLOOR_REST, FLOOR_KITCHEN]) add(`t${f}`, kit.floor(f, 0, 0));
        add(`t${WALL}`, kit.wall(10, true));
        add(`t${GLASS_WALL}`, kit.glassWall(10, true));
        for (const kind of Object.keys(ITEM_LABEL) as ItemKind[]) {
            // desks are pictured bare: chairs are their own cards
            const sp = kit.item({ id: "thumb", kind, col: 0, row: 0, chair: null });
            if (sp) add(kind, isAuraLamp(kind) && sp.overlay ? switchedOn(sp, sp.overlay) : sp);
        }
        for (const finish of COUNTER_FINISHES) add(`counter:${finish}`, kit.item({ id: "thumb", kind: "counter", col: 0, row: 0, finish })!);
        for (const e of catalog) {
            const sp = kit.item({ id: "thumb", kind: e.like, col: 0, row: 0, chair: null, skin: e.skin });
            if (sp) add(`skin:${e.skin}`, sp);
        }
        for (const ch of CHAIR_KINDS) add(`c:${ch}`, kit.chair(ch));
        return out;
    }, [kit, catalog]);
}

type Props = {
    layout: Layout;
    kit: StyleKit | null;
    scheme: Scheme;
    styleId: string;
    onStyle: (id: string) => void;
    tool: Tool;
    onTool: (t: Tool) => void;
    selected: Item | null;
    onEdit: (l: Layout) => void;
    canUndo: boolean;
    onUndo: () => void;
    problems: Problem[];
    saving: boolean;
    onCancel: () => void;
    onSave: () => void;
};

/** The furniture for every office, then what this one adds, then the offices themselves. */
export const categoriesFor = (office: ResolvedOffice, packs: readonly OfficePack[]): Category[] => [
    ...CATEGORIES,
    ...(office.catalog.length ? [{ id: "extras", label: "officeCatExtras" as const, cards: office.catalog.map((e) => ({ item: e.like, skin: e.skin, name: e.name })) }] : []),
    { id: "style", label: "officeCatStyle", cards: packs.map((p) => ({ style: p.id })) },
];

export function OfficeEditBar({ layout, kit, scheme, styleId, onStyle, tool, onTool, selected, onEdit, canUndo, onUndo, problems, saving, onCancel, onSave }: Props) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [badFile, setBadFile] = useState(false);
    useEffect(() => setBadFile(false), [layout]);
    /** Loads an exported room into the editor as one undoable step; nothing is saved until Save. */
    const importLayout = async (file: File) => {
        const got = readLayoutFile(await file.text());
        setBadFile(!got);
        if (!got) return;
        // the style first: picking one may bring its own room
        if (got.style && getOfficePack(got.style)) onStyle(got.style);
        onEdit(got.layout);
    };
    const packs = useOfficePacks();
    const offices = useMemo(() => packs.map((p) => officeFor(p.id)), [packs]);
    const office = officeFor(styleId);
    const [managing, setManaging] = useState(false);
    const categories = useMemo(() => categoriesFor(office, packs), [office, packs]);
    const previewCards = useMemo(() => new Map(categories.map((c) => [c.id, previewableCards(c.cards)])), [categories]);
    const thumbs = useThumbs(kit, office.catalog);
    const styleThumbs = useStylePreviews(offices, scheme);
    const [catId, setCatId] = useState("work");
    const [previews, setPreviews] = useState<Record<string, number>>({});
    const cat = categories.find((c) => c.id === catId) ?? categories[0]!;
    const problem = problems[0];
    const thumbFor = (key: string) => styleThumbs.get(key) ?? thumbs?.get(key);

    // gently cycle one category tile at a time to a random different item from its set
    useEffect(() => {
        if (typeof window === "undefined") return;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        let turn = 0;
        const id = window.setInterval(() => {
            const target = categories[turn % categories.length]!;
            turn += 1;
            const list = previewCards.get(target.id) ?? [];
            if (list.length <= 1) return;
            setPreviews((cur) => ({ ...cur, [target.id]: pickNextPreview(cur[target.id] ?? 0, list.length) }));
        }, PREVIEW_CYCLE_MS);
        return () => window.clearInterval(id);
    }, [categories, previewCards]);

    return (
        <div className="office-editbar" data-testid="office-editbar" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="office-strip">
                <button type="button" className="office-move" aria-pressed={tool.kind === "move"} onClick={() => onTool({ kind: "move" })} title={t("officeToolMove")} data-testid="office-tool-move">
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                        <path d="M6 3l12 9-5.5 1.2L15.5 20l-2.6 1.1-3-6.8L6 18z" />
                    </svg>
                    <span>{t("officeToolMove")}</span>
                </button>
                {selected ? (
                    <span className="office-selected">
                        <b>{office.catalog.find((e) => e.skin === selected.skin)?.name ?? t(ITEM_LABEL[selected.kind])}</b>
                        {canRemoveItem(layout, selected.id) && (
                            <button type="button" className="icon-btn" aria-label={t("officeRemove")} title={t("officeRemove")} onClick={() => onEdit(removeItem(layout, selected.id))} data-testid="office-remove">
                                <IconTrash size={17} />
                            </button>
                        )}
                    </span>
                ) : (
                    <span className="office-selected office-canvas-hint">{t("officeCanvasHint")}</span>
                )}
                <span className="office-problem" role="status" data-bad={problem || badFile ? "" : undefined}>
                    {badFile ? t("officeImportBad") : problem ? t(problem.kind === "noDoor" ? "officeNoDoor" : problem.kind === "tooBig" ? "officeTooBig" : "officeUnreachable") : ""}
                </span>
                <span className="office-actions">
                    <button type="button" className="icon-btn" aria-label={t("officeUndo")} title={t("officeUndo")} disabled={!canUndo} onClick={onUndo} data-testid="office-undo">
                        <IconRewind size={17} />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t("officeExport")} title={t("officeExport")} onClick={() => downloadJson(layoutFileName(new Date()), layoutFileText(layout, styleId))} data-testid="office-export">
                        <IconExport size={17} />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t("officeImport")} title={t("officeImport")} onClick={() => fileRef.current?.click()} data-testid="office-import">
                        <IconImport size={17} />
                    </button>
                    <input
                        ref={fileRef}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void importLayout(f);
                        }}
                        data-testid="office-import-file"
                    />
                    <button type="button" className="btn office-reset" title={t("officeResetHint")} onClick={() => onEdit(office.defaultLayout ?? defaultLayout())} data-testid="office-reset">
                        {t("officeReset")}
                    </button>
                    <button type="button" className="btn" onClick={onCancel} data-testid="office-cancel">
                        {t("officeCancel")}
                    </button>
                    <button type="button" className="btn btn-primary" disabled={saving || problems.length > 0} onClick={onSave} data-testid="office-save">
                        {t("officeSave")}
                    </button>
                </span>
            </div>
            <div className="office-build">
                <div className="office-cats" role="tablist">
                    {categories.map((c) => {
                        const pool = previewCards.get(c.id) ?? [];
                        const card = pool[(previews[c.id] ?? 0) % Math.max(1, pool.length)];
                        const key = card ? cardThumbKey(card) : null;
                        const pic = key ? thumbFor(key) : undefined;
                        const zoom = pic ? previewZoom(pic.w, pic.h, 64, 48, 2) : 1;
                        return (
                            <button key={c.id} type="button" role="tab" className="office-cat" aria-selected={c.id === cat.id} onClick={() => setCatId(c.id)} data-testid={`office-cat-${c.id}`}>
                                <span className="office-cat-pic" data-style={c.id === "style" ? "" : undefined}>
                                    {pic && <img key={key} src={pic.src} width={pic.w * zoom} height={pic.h * zoom} alt="" />}
                                </span>
                                <span className="office-cat-label">{t(c.label)}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="office-cards" role="tabpanel">
                    {cat.cards.map((c) => {
                        const key = cardThumbKey(c);
                        if ("style" in c) {
                            const on = styleId === c.style;
                            const label = packName(officeFor(c.style).pack);
                            const pic = thumbFor(key);
                            const zoom = pic ? previewZoom(pic.w, pic.h, 128, 96, 2) : 1;
                            return (
                                <button key={key} type="button" className="office-card office-card-style" aria-pressed={on} title={label} onClick={() => onStyle(c.style)} data-testid={`office-card-style-${c.style}`}>
                                    <span className="office-card-pic">
                                        {pic && <img src={pic.src} width={pic.w * zoom} height={pic.h * zoom} alt="" />}
                                    </span>
                                    <span className="office-card-label">{label}</span>
                                </button>
                            );
                        }
                        const tl = cardTool(c);
                        const on = sameTool(tool, tl);
                        const label = "name" in c && c.name ? c.name : ("finish" in c && c.finish ? `${t(FINISH_LABEL[c.finish])} · ` : "") + t("tile" in c ? TILE_LABEL[c.tile]! : "chair" in c ? (c.chair ? CHAIR_LABEL[c.chair] : "officeRemoveChair") : ITEM_LABEL[c.item]);
                        const pic = thumbFor(key);
                        // whole art pixels, as big as the card allows
                        const zoom = pic ? Math.max(1, Math.min(3, Math.floor(96 / pic.w), Math.floor(84 / pic.h))) : 1;
                        return (
                            <button key={key} type="button" className="office-card" aria-pressed={on} title={label} onClick={() => onTool(on ? { kind: "move" } : tl)} data-testid={`office-card-${key}`}>
                                <span className="office-card-pic" data-tile={"tile" in c ? "" : undefined}>
                                    {pic ? <img src={pic.src} width={pic.w * zoom} height={pic.h * zoom} alt="" /> : <i className="office-erase" />}
                                </span>
                                <span className="office-card-label">{label}</span>
                            </button>
                        );
                    })}
                    {cat.id === "style" && (
                        <button type="button" className="office-card office-card-style" onClick={() => setManaging(true)} data-testid="office-packs-open">
                            <span className="office-card-pic">
                                <IconImport size={28} />
                            </span>
                            <span className="office-card-label">{t("officePacksManage")}</span>
                        </button>
                    )}
                </div>
            </div>
            {managing && <OfficePacksDialog layout={layout} styleId={styleId} onStyle={onStyle} onClose={() => setManaging(false)} />}
            {tool.kind !== "move" && (
                <div className="office-hint">
                    {t(tool.kind === "paint" ? "officePaintHint" : tool.kind === "chair" ? (tool.chair ? "officeChairHint" : "officeRemoveChairHint") : layerOf(tool.item) === "counter" ? "officePlaceOnCounterHint" : "officePlaceHint")}
                </div>
            )}
        </div>
    );
}
