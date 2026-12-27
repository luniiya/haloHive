// The layout editor's build panel, docked at the bottom: a top strip (move, the selected item, undo,
// reset, cancel, save), a 2xN category preview grid on the left, and the selected category's placeable
// cards on the right. Picking a card arms it; picking it again goes back to moving things.

import { useEffect, useMemo, useRef, useState } from "react";

import { t, type MessageKey } from "@/i18n";
import { IconExport, IconImport, IconRewind, IconTrash } from "@/ui/icons";
import { CHAIR_LABEL, FINISH_LABEL, ITEM_LABEL } from "./deskConfigModel";
import { cardThumbKey, OFFICE_STYLE_LABEL, pickNextPreview, previewableCards, previewZoom, renderStylePreview, type BuildCard } from "./editBarModel";
import { canRemoveItem, removeItem, type Problem } from "./editorModel";
import { layoutFileName, layoutFileText, readLayoutFile } from "./layoutFileModel";
import { CHAIR_KINDS, COUNTER_FINISHES, defaultLayout, FLOOR_KITCHEN, FLOOR_REST, FLOOR_WORK, GLASS_WALL, layerOf, VOID, WALL, type ChairKind, type CounterFinish, type Item, type ItemKind, type Layout, type Tile } from "./officeModel";
import { Painter } from "./paint";
import { loadKit, OFFICE_STYLES } from "./styles";
import type { Scheme, StyleKit } from "./styles/types";

export type Tool = { kind: "move" } | { kind: "paint"; tile: Tile } | { kind: "place"; item: ItemKind; finish?: CounterFinish } | { kind: "chair"; chair: ChairKind | null };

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
    { id: "lights", label: "officeCatLights", cards: [{ item: "lamp" }, { item: "lavaLamp" }, { item: "mushroomLamp" }, { item: "moonLamp" }, { item: "lantern" }, { item: "starLamp" }] },
    { id: "style", label: "officeCatStyle", cards: OFFICE_STYLES.map((s) => ({ style: s.id })) },
];

const PREVIEW_CARDS: Record<string, BuildCard[]> = Object.fromEntries(CATEGORIES.map((c) => [c.id, previewableCards(c.cards)]));
const PREVIEW_CYCLE_MS = 1100;

const cardTool = (c: Exclude<BuildCard, { style: string }>): Tool =>
    "tile" in c ? { kind: "paint", tile: c.tile } : "chair" in c ? { kind: "chair", chair: c.chair } : { kind: "place", item: c.item, finish: c.finish };
const sameTool = (a: Tool, b: Tool) =>
    a.kind === "paint" && b.kind === "paint"
        ? a.tile === b.tile
        : a.kind === "place" && b.kind === "place"
          ? a.item === b.item && a.finish === b.finish
          : a.kind === "chair" && b.kind === "chair"
            ? a.chair === b.chair
            : a.kind === b.kind;

type Thumb = { src: string; w: number; h: number };
const stylePreviewCache = new Map<string, Thumb>();

/** Loads mini-room previews for every UI style in the current light/dark scheme. */
function useStylePreviews(scheme: Scheme): Map<string, Thumb> {
    const [map, setMap] = useState<Map<string, Thumb>>(() => {
        const init = new Map<string, Thumb>();
        for (const st of OFFICE_STYLES) {
            const cached = stylePreviewCache.get(`${st.id}:${scheme}`);
            if (cached) init.set(`s:${st.id}`, cached);
        }
        return init;
    });
    useEffect(() => {
        let live = true;
        void Promise.all(
            OFFICE_STYLES.map(async (st) => {
                const ck = `${st.id}:${scheme}`;
                let thumb = stylePreviewCache.get(ck);
                if (!thumb) {
                    const kit = await loadKit(st, scheme);
                    thumb = renderStylePreview(kit);
                    stylePreviewCache.set(ck, thumb);
                }
                return [`s:${st.id}`, thumb] as const;
            }),
        ).then((entries) => {
            if (live) setMap(new Map(entries));
        });
        return () => void (live = false);
    }, [scheme]);
    return map;
}

/** Pictures of the floors and furniture, cut from the style's own sprites. */
function useThumbs(kit: StyleKit | null) {
    return useMemo(() => {
        if (!kit) return null;
        const out = new Map<string, { src: string; w: number; h: number }>();
        const add = (key: string, sp: { img: HTMLCanvasElement; w: number; h: number }) => out.set(key, { src: sp.img.toDataURL(), w: sp.w, h: sp.h });
        for (const f of [FLOOR_WORK, FLOOR_REST, FLOOR_KITCHEN]) add(`t${f}`, kit.floor(f, 0, 0));
        add(`t${WALL}`, kit.wall(10, true));
        add(`t${GLASS_WALL}`, kit.glassWall(10, true));
        for (const kind of Object.keys(ITEM_LABEL) as ItemKind[]) {
            const sp = kit.item({ id: "thumb", kind, col: 0, row: 0, chair: null });
            if (!sp) continue;
            if (sp.back) {
                const w = Math.max(sp.w, sp.back.w);
                const h = Math.max(sp.h, sp.back.h);
                const merged = new Painter(w, h)
                    .image(sp.back.img, sp.back.dx ?? 0, h - sp.back.h + (sp.back.dy ?? 0))
                    .image(sp.img, sp.dx ?? 0, h - sp.h + (sp.dy ?? 0))
                    .done();
                add(kind, merged);
            } else {
                add(kind, sp);
            }
        }
        for (const finish of COUNTER_FINISHES) add(`counter:${finish}`, kit.item({ id: "thumb", kind: "counter", col: 0, row: 0, finish })!);
        for (const ch of CHAIR_KINDS) add(`c:${ch}`, kit.chair(ch));
        return out;
    }, [kit]);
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

/** Saves the room being edited (and its style) as a JSON file. */
function exportLayout(layout: Layout, styleId: string) {
    const url = URL.createObjectURL(new Blob([layoutFileText(layout, styleId)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = layoutFileName(new Date());
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OfficeEditBar({ layout, kit, scheme, styleId, onStyle, tool, onTool, selected, onEdit, canUndo, onUndo, problems, saving, onCancel, onSave }: Props) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [badFile, setBadFile] = useState(false);
    useEffect(() => setBadFile(false), [layout]);
    /** Loads an exported room into the editor as one undoable step; nothing is saved until Save. */
    const importLayout = async (file: File) => {
        const got = readLayoutFile(await file.text());
        setBadFile(!got);
        if (!got) return;
        onEdit(got.layout);
        if (got.style && OFFICE_STYLES.some((s) => s.id === got.style)) onStyle(got.style);
    };
    const thumbs = useThumbs(kit);
    const styleThumbs = useStylePreviews(scheme);
    const [catId, setCatId] = useState("work");
    const [previews, setPreviews] = useState<Record<string, number>>(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])));
    const cat = CATEGORIES.find((c) => c.id === catId) ?? CATEGORIES[0]!;
    const problem = problems[0];
    const thumbFor = (key: string) => styleThumbs.get(key) ?? thumbs?.get(key);

    // gently cycle one category tile at a time to a random different item from its set
    useEffect(() => {
        if (typeof window === "undefined") return;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        let turn = 0;
        const id = window.setInterval(() => {
            const target = CATEGORIES[turn % CATEGORIES.length]!;
            turn += 1;
            const list = PREVIEW_CARDS[target.id] ?? [];
            if (list.length <= 1) return;
            setPreviews((cur) => ({ ...cur, [target.id]: pickNextPreview(cur[target.id] ?? 0, list.length) }));
        }, PREVIEW_CYCLE_MS);
        return () => window.clearInterval(id);
    }, []);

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
                        <b>{t(ITEM_LABEL[selected.kind])}</b>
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
                    <button type="button" className="icon-btn" aria-label={t("officeExport")} title={t("officeExport")} onClick={() => exportLayout(layout, styleId)} data-testid="office-export">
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
                    <button type="button" className="btn office-reset" title={t("officeResetHint")} onClick={() => onEdit(defaultLayout())} data-testid="office-reset">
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
                    {CATEGORIES.map((c) => {
                        const pool = PREVIEW_CARDS[c.id] ?? [];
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
                            const label = t(OFFICE_STYLE_LABEL[c.style] ?? "officeStylePastel");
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
                        const label = ("finish" in c && c.finish ? `${t(FINISH_LABEL[c.finish])} · ` : "") + t("tile" in c ? TILE_LABEL[c.tile]! : "chair" in c ? (c.chair ? CHAIR_LABEL[c.chair] : "officeRemoveChair") : ITEM_LABEL[c.item]);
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
                </div>
            </div>
            {tool.kind !== "move" && (
                <div className="office-hint">
                    {t(tool.kind === "paint" ? "officePaintHint" : tool.kind === "chair" ? (tool.chair ? "officeChairHint" : "officeRemoveChairHint") : layerOf(tool.item) === "counter" ? "officePlaceOnCounterHint" : "officePlaceHint")}
                </div>
            )}
        </div>
    );
}
