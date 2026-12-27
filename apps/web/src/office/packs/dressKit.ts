// Turns the base pack's art into a pack's own: re-inks tiles from the palette, then swaps in the pack's sprites.
// Anything a pack does not bring, or that fails to load or draw, stays the base's.

import type { Pose } from "../chibis";
import { chairOf, DESK_SEAT, finishOf, FLOOR_KITCHEN, FLOOR_REST, FLOOR_WORK, isDeskKind, rotOf, TILE, type Item } from "../officeModel";
import { canvas, loadImage, Painter, type Sprite } from "../paint";
import { mixHex } from "../skyModel";
import { dimSprite } from "../styles/night";
import type { ItemSprite, Scheme, StyleKit } from "../styles/types";
import { tintPixels } from "./paletteModel";
import type { CatalogEntry, OfficePalette, SpriteContext, SpriteRenderer, SpriteSource } from "./types";

/** Largest side of an image sprite, in art pixels. */
export const MAX_SPRITE = 256;
/** Rows of a wall face: its cap on top, its baseboard at the bottom. */
const WALL_CAP = 5;
const WALL_TRIM = 4;
/** A chair's picture is 24 wide, and its feet are this far above the desk's bottom edge. */
const CHAIR_LIFT = 10;

const FLOOR_KEY: Record<number, string> = { [FLOOR_WORK]: "tile:work", [FLOOR_REST]: "tile:lounge", [FLOOR_KITCHEN]: "tile:kitchen" };

/** Loads an image sprite; rejects when it can't be decoded or is too big. */
export async function loadSprite(src: string): Promise<Sprite> {
    const img = await loadImage(src);
    if (!img.width || !img.height || img.width > MAX_SPRITE || img.height > MAX_SPRITE) throw new Error(`must be at most ${MAX_SPRITE}x${MAX_SPRITE} pixels (it is ${img.width}x${img.height})`);
    return new Painter(img.width, img.height).image(img).done();
}

type Band = readonly [y0: number, y1: number, color: string | undefined];

/** A copy of a sprite with some of its rows re-inked. */
function tinted<T extends Sprite>(sprite: T, bands: readonly Band[]): T {
    if (!bands.some(([, , color]) => color)) return sprite;
    const { c, g } = canvas(sprite.w, sprite.h);
    g.drawImage(sprite.img, 0, 0);
    const image = g.getImageData(0, 0, sprite.w, sprite.h);
    for (const [y0, y1, color] of bands) if (color) tintPixels(image.data, sprite.w, y0, y1, color);
    g.putImageData(image, 0, 0);
    return { ...sprite, img: c };
}

/** An image cut to a tile's size, standing on its bottom edge. */
const asTile = (s: Sprite, h: number): Sprite => new Painter(TILE, h).image(s.img, 0, h - s.h).done();

function keep<V>() {
    const kept = new Map<string, V>();
    return (key: string, make: () => V): V => {
        if (!kept.has(key)) kept.set(key, make());
        return kept.get(key)!;
    };
}

export type Dress = { scheme: Scheme; palette: OfficePalette; sprites: Readonly<Record<string, SpriteSource>>; catalog: readonly CatalogEntry[] };

export async function dressKit(base: StyleKit, { scheme, palette, sprites, catalog }: Dress): Promise<StyleKit> {
    const sources: [string, SpriteSource][] = [...Object.entries(sprites), ...catalog.map((e): [string, SpriteSource] => [`skin:${e.skin}`, e.sprite])];
    if (!sources.length && !Object.keys(palette).length) return base;

    const draw = new Map<string, SpriteRenderer>();
    await Promise.all(
        sources.map(async ([key, source]) => {
            if (typeof source === "function") return void draw.set(key, source);
            try {
                const day = await loadSprite(source);
                // agents are dimmed by the view, along with the rest of them
                const sprite = scheme === "dark" && !key.startsWith("character:") ? dimSprite(day) : day;
                draw.set(key, () => sprite);
            } catch (error) {
                console.warn(`office pack: "${key}" keeps its base art:`, error);
            }
        }),
    );
    /** The pack's own sprite for the first key it has, or null. */
    const own = (keys: readonly string[], context: Omit<SpriteContext, "key" | "scheme" | "palette">): ItemSprite | null => {
        const key = keys.find((k) => draw.has(k));
        if (!key) return null;
        try {
            return draw.get(key)!({ ...context, key, scheme, palette });
        } catch (error) {
            console.warn(`office pack: "${key}" keeps its base art:`, error);
            return null;
        }
    };

    const cap = base.wallCap ?? WALL_CAP;
    /** Wall art: just the cap when seen from above, else cap, face and baseboard. */
    const wallBands = (s: Sprite): Band[] => (s.h <= TILE ? [[0, s.h, palette.wallCap]] : [[0, cap, palette.wallCap], [cap, s.h - WALL_TRIM, palette.wall], [s.h - WALL_TRIM, s.h, palette.trim]]);
    const kitchen = [palette.kitchenTile, palette.kitchenTileAlt ?? (palette.kitchenTile && mixHex(palette.kitchenTile, "#ffffff", 0.1))];
    const floorColor = (kind: number, alt: number) => (kind === FLOOR_KITCHEN ? kitchen[alt] : kind === FLOOR_REST ? palette.lounge : palette.floor);

    const floors = keep<Sprite>();
    const walls = keep<ReturnType<StyleKit["glassWall"]>>();
    const items = keep<ItemSprite | null>();
    const chairs = keep<Sprite>();
    const characters = keep<Sprite | null>();

    const wall = (key: "tile:wall" | "tile:glass", art: StyleKit["glassWall"], mask: number, floorBelow: boolean) =>
        walls(`${key}:${mask}:${floorBelow}`, () => {
            const plain = art(mask, floorBelow);
            const drawn = tinted(plain, wallBands(plain));
            // only a wall's face can be swapped; seen from above it is a plain cap
            const mine = floorBelow ? own([key], { base: drawn, mask }) : null;
            return mine ? { holes: drawn.holes, ...asTile(mine, 2 * TILE) } : drawn;
        });
    const chair = (kind: Parameters<StyleKit["chair"]>[0]) => own([`chair:${kind}`], { base: base.chair(kind) });

    return {
        wallCap: cap,
        floor: (kind, col, row) => {
            const alt = (((col + row) % 2) + 2) % 2;
            return floors(`${kind}:${alt}`, () => {
                const drawn = base.floor(kind, alt, 0);
                const inked = tinted(drawn, [[0, drawn.h, floorColor(kind, alt)]]);
                const mine = own([FLOOR_KEY[kind] ?? "tile:work"], { base: inked });
                return mine ? asTile(mine, TILE) : inked;
            });
        },
        wall: (mask, floorBelow) => wall("tile:wall", base.wall, mask, floorBelow),
        glassWall: (mask, floorBelow) => wall("tile:glass", base.glassWall, mask, floorBelow),
        item: (it: Item) => {
            const rot = rotOf(it);
            const seat = chairOf(it);
            // a skin of the base pack is drawn by the base, so it counts even when it is not one of ours
            const key = [it.kind, rot, finishOf(it), seat, it.skin, (((it.col + it.row) % 2) + 2) % 2].join(":");
            return items(key, () => {
                const drawn = base.item(it);
                const mine = own([...(it.skin ? [`skin:${it.skin}`] : []), `item:${it.kind}@${rot}`, `item:${it.kind}`], { base: drawn, item: it });
                let sprite = mine ? { ...mine, back: mine.back ?? drawn?.back } : drawn;
                const sit = sprite && seat && isDeskKind(it.kind) ? chair(seat) : null;
                if (sprite && sit && isDeskKind(it.kind)) sprite = { ...sprite, back: { ...sit, dx: DESK_SEAT[it.kind].x - Math.floor(sit.w / 2), dy: -CHAIR_LIFT } };
                return sprite;
            });
        },
        chair: (kind) => chairs(kind, () => chair(kind) ?? base.chair(kind)),
        character: (harness, pose: Pose, tick) => characters(`${harness}:${pose}:${tick % 8}`, () => own([`character:${harness}@${pose}`, `character:${harness}`], { base: null, harness, pose, tick: tick % 8 }) ?? base.character?.(harness, pose, tick) ?? null),
    };
}
