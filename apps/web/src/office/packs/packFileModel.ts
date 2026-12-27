// Office packs as JSON files: checks one someone wrote or shared, and writes the current office as a starting point.
// A file holds data only. Images are embedded, so a pack never makes the app fetch anything.

import { ITEM_KINDS, parseLayout, reframe } from "../editorModel";
import { CHAIR_KINDS, type Item, type ItemKind, type Layout } from "../officeModel";
import { HEX, HEX_ALPHA } from "./paletteModel";
import { PACK_ID } from "./registry";
import { BUBBLE_COLORS, ROOM_COLORS, type BackdropSpec, type CatalogExtension, type GroundKind, type OfficePack, type OfficePalette } from "./types";

export const PACK_KIND = "halohive-office-pack";
export const PACK_FORMAT = 1;
/** Browser storage holds about 5 MB for the whole app. */
export const MAX_PACK_CHARS = 2_000_000;
const MAX_LIST = 200;

const PALETTE_COLORS: readonly string[] = [...ROOM_COLORS, ...BUBBLE_COLORS];
const GROUND_KINDS: readonly GroundKind[] = ["tower", "cloud", "none"];
const DATA_URL = /^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export type PackResult = { ok: true; pack: OfficePack } | { ok: false; errors: string[] };

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Whether a sprite key names something the office draws. */
export function isSpriteKey(key: string): boolean {
    const [, group, name = "", variant] = /^(tile|item|chair|character):([A-Za-z0-9-]+)(?:@([a-z0-9]+))?$/.exec(key) ?? [];
    if (group === "tile") return !variant && ["work", "lounge", "kitchen", "wall", "glass"].includes(name);
    if (group === "item") return (ITEM_KINDS as readonly string[]).includes(name) && (!variant || /^[0-3]$/.test(variant));
    if (group === "chair") return !variant && (CHAIR_KINDS as readonly string[]).includes(name);
    return group === "character" && (!variant || ["idle", "work", "sleep", "walk"].includes(variant));
}

/** A room anyone can have: desks lose their project, which names a machine and a folder. */
const withoutProjects = (l: Layout): Layout => ({ ...l, items: l.items.map(({ project: _, ...it }): Item => it) });

/** Checks a parsed file and copies out only what a pack may hold, or lists everything wrong with it. */
export function readPack(raw: unknown): PackResult {
    const errors: string[] = [];
    const bad = (path: string, want: string) => void errors.push(`${path}: ${want}`);
    if (!isObject(raw) || raw.kind !== PACK_KIND) return { ok: false, errors: [`kind: must be "${PACK_KIND}"`] };
    if (raw.format !== PACK_FORMAT) return { ok: false, errors: [`format: must be ${PACK_FORMAT}`] };

    const known = (o: Record<string, unknown>, path: string, keys: readonly string[]) => {
        for (const key of Object.keys(o)) if (!keys.includes(key)) bad(path + key, `unknown field (expected one of ${keys.join(", ")})`);
    };
    const text = (o: Record<string, unknown>, key: string, max: number, path = ""): string | undefined => {
        const v = o[key];
        if (v === undefined) return undefined;
        if (typeof v === "string" && v.trim() && v.length <= max) return v.trim();
        return bad(path + key, `must be text of 1 to ${max} characters`), undefined;
    };
    const color = (v: unknown, path: string, alpha = false): string | undefined => {
        if (typeof v === "string" && (alpha ? HEX_ALPHA : HEX).test(v)) return v.toLowerCase();
        return bad(path, `must be a color like "#aabbcc"${alpha ? ' or "#aabbcc80"' : ""}`), undefined;
    };
    const image = (v: unknown, path: string): string => {
        if (typeof v === "string" && DATA_URL.test(v)) return v;
        return bad(path, "must be a data:image/png;base64 or data:image/webp;base64 URL"), "";
    };
    const palette = (key: "palette" | "nightPalette"): OfficePalette | undefined => {
        const v = raw[key];
        if (v === undefined) return undefined;
        if (!isObject(v)) return bad(key, "must be an object of colors"), undefined;
        known(v, `${key}.`, PALETTE_COLORS);
        const out: Record<string, string> = {};
        for (const name of PALETTE_COLORS) {
            const c = v[name] === undefined ? undefined : color(v[name], `${key}.${name}`, name === "lighting");
            if (c) out[name] = c;
        }
        return out;
    };
    const colors = (v: unknown, path: string): string[] | undefined => {
        if (v === undefined) return undefined;
        if (!Array.isArray(v) || !v.length || v.length > 8) return bad(path, "must be a list of 1 to 8 colors"), undefined;
        return v.map((c, i) => color(c, `${path}[${i}]`) ?? "");
    };
    const backdrop = (): BackdropSpec | undefined => {
        const v = raw.backdrop;
        if (v === undefined) return undefined;
        if (!isObject(v)) return bad("backdrop", 'must be an object like { "colors": ["#101020", "#302050"] }'), undefined;
        known(v, "backdrop.", ["colors", "nightColors", "stars", "grid"]);
        if (v.colors === undefined) bad("backdrop.colors", "is required");
        const nightColors = colors(v.nightColors, "backdrop.nightColors");
        const stars = v.stars === undefined ? undefined : color(v.stars, "backdrop.stars", true);
        const grid = v.grid === undefined ? undefined : color(v.grid, "backdrop.grid", true);
        return { colors: colors(v.colors, "backdrop.colors") ?? [], ...(nightColors && { nightColors }), ...(stars && { stars }), ...(grid && { grid }) };
    };
    const sprites = (): Record<string, string> | undefined => {
        const v = raw.sprites;
        if (v === undefined) return undefined;
        if (!isObject(v) || Object.keys(v).length > MAX_LIST) return bad("sprites", `must be an object of at most ${MAX_LIST} images`), undefined;
        const out: Record<string, string> = {};
        for (const [key, src] of Object.entries(v)) {
            if (isSpriteKey(key)) out[key] = image(src, `sprites["${key}"]`);
            else bad(`sprites["${key}"]`, 'unknown sprite (expected a key like "tile:wall", "item:sofa", "chair:mesh" or "character:claude")');
        }
        return out;
    };
    const catalog = (): CatalogExtension[] | undefined => {
        const v = raw.catalogExtensions;
        if (v === undefined) return undefined;
        if (!Array.isArray(v) || v.length > MAX_LIST) return bad("catalogExtensions", `must be a list of at most ${MAX_LIST} items`), undefined;
        const ids = new Set<string>();
        return v.flatMap((e: unknown, i): CatalogExtension[] => {
            const path = `catalogExtensions[${i}]`;
            if (!isObject(e)) return bad(path, "must be an object"), [];
            known(e, `${path}.`, ["id", "name", "like", "sprite"]);
            const id = typeof e.id === "string" ? e.id : "";
            if (!PACK_ID.test(id)) bad(`${path}.id`, "must be lowercase letters, digits and dashes");
            else if (ids.has(id)) bad(`${path}.id`, `"${id}" is used twice`);
            ids.add(id);
            if (!(ITEM_KINDS as readonly unknown[]).includes(e.like)) bad(`${path}.like`, `must be a kind of furniture (${ITEM_KINDS.join(", ")})`);
            if (e.name === undefined) bad(`${path}.name`, "is required");
            return [{ id, name: text(e, "name", 40, `${path}.`) ?? "", like: e.like as ItemKind, sprite: image(e.sprite, `${path}.sprite`) }];
        });
    };
    const layout = (): Layout | undefined => {
        const v = raw.defaultLayout;
        if (v === undefined) return undefined;
        const parsed = parseLayout(v);
        if (!parsed) return bad("defaultLayout", "is not a Hive layout (export one from the editor)"), undefined;
        const kept = new Set(parsed.items.map((it) => it.id));
        ((v as Layout).items as unknown[]).forEach((it, i) => {
            if (!isObject(it) || !kept.has(it.id as string)) bad(`defaultLayout.items[${i}]`, "is not furniture the office knows");
        });
        return withoutProjects(parsed);
    };

    known(raw, "", ["kind", "format", "id", "name", "description", "author", "version", "previewColor", "base", "supportsDayNight", "palette", "nightPalette", "sprites", "catalogExtensions", "defaultLayout", "backdrop", "ground"]);
    const id = typeof raw.id === "string" ? raw.id : "";
    if (!PACK_ID.test(id)) bad("id", "must be 1 to 48 lowercase letters, digits and dashes");
    if (raw.name === undefined) bad("name", "is required");
    if (raw.base !== undefined && (typeof raw.base !== "string" || !PACK_ID.test(raw.base))) bad("base", "must be the id of an office pack");
    if (raw.base !== undefined && raw.base === id) bad("base", "can't be the pack itself");
    if (raw.supportsDayNight !== undefined && typeof raw.supportsDayNight !== "boolean") bad("supportsDayNight", "must be true or false");
    if (raw.ground !== undefined && !(GROUND_KINDS as readonly unknown[]).includes(raw.ground)) bad("ground", `must be one of ${GROUND_KINDS.join(", ")}`);
    const fields: OfficePack = {
        id,
        name: text(raw, "name", 60) ?? "",
        description: text(raw, "description", 300),
        author: text(raw, "author", 80),
        version: text(raw, "version", 30),
        previewColor: raw.previewColor === undefined ? undefined : color(raw.previewColor, "previewColor"),
        base: raw.base as string | undefined,
        supportsDayNight: raw.supportsDayNight as boolean | undefined,
        palette: palette("palette"),
        nightPalette: palette("nightPalette"),
        sprites: sprites(),
        catalogExtensions: catalog(),
        defaultLayout: layout(),
        backdrop: backdrop(),
        ground: raw.ground as GroundKind | undefined,
    };
    if (errors.length) return { ok: false, errors };
    return { ok: true, pack: Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as OfficePack };
}

/** Reads a pack file's text. */
export function readPackText(text: string): PackResult {
    if (text.length > MAX_PACK_CHARS) return { ok: false, errors: [`the file is larger than ${MAX_PACK_CHARS / 1_000_000} MB`] };
    try {
        return readPack(JSON.parse(text));
    } catch (error) {
        return { ok: false, errors: [`not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
    }
}

/** A pack that came from a file, as that file. */
export const packFile = (pack: OfficePack) => ({ kind: PACK_KIND, format: PACK_FORMAT, ...pack });

/**
 * The current office as a new pack to edit: its room as the default layout and its colors spelled out. An imported
 * pack is copied whole. Any other pack may hold code, which a file can't, so the new pack builds on it instead.
 */
export function packTemplate(pack: OfficePack, layout: Layout, imported: boolean): string {
    const { id, name, palette, nightPalette } = pack;
    const from: OfficePack = imported ? pack : { id, name, base: id, ...(pack.previewColor && { previewColor: pack.previewColor }), ...(palette && { palette }), ...(nightPalette && { nightPalette }) };
    // never signs somebody else's edits with the first author's name
    const { author: _, ...rest } = from;
    const own = { ...rest, id: `my-${id.replace(/^my-/, "")}`.slice(0, 48), name: `My ${name.replace(/^My /, "")}`.slice(0, 60), version: "1.0.0" };
    return JSON.stringify({ ...packFile(own), defaultLayout: withoutProjects(reframe(layout, 0).layout) }, null, 2) + "\n";
}
