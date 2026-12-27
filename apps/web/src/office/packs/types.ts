// What an office pack is: everything that gives the Hive one look, in one object. Every field but the id and name is
// optional; whatever a pack leaves out comes from its `base` pack. Authoring guide: docs/office-packs.md.

import type { MessageKey } from "@/i18n";
import type { Pose } from "../chibis";
import type { Item, ItemKind, Layout } from "../officeModel";
import type { OutsideTheme } from "../outsideModel";
import type { Sprite } from "../paint";
import type { Sky, SkyFamily } from "../skyModel";
import type { ItemSprite, Scheme, StyleKit, StyleTokens } from "../styles/types";

/** Colors of the room itself. They re-ink the base pack's textures, so grain, stripes and outlines stay. */
export const ROOM_COLORS = ["wall", "wallCap", "trim", "floor", "lounge", "kitchenTile", "kitchenTileAlt", "lighting", "backdrop"] as const;
/** Colors of the speech bubbles over the agents. */
export const BUBBLE_COLORS = ["ink", "bubble", "bubbleEdge", "alert", "alertInk"] as const;

export type PaletteColor = (typeof ROOM_COLORS)[number] | (typeof BUBBLE_COLORS)[number];
/** `#rrggbb` colors. `lighting` is a wash over the whole room and may carry its strength (`#rrggbbaa`). */
export type OfficePalette = Partial<Record<PaletteColor, string>>;

export type SpriteContext = {
    /** The key being drawn, e.g. `item:sofa`. */
    key: string;
    scheme: Scheme;
    palette: OfficePalette;
    /** What the base pack draws here (null for a character with its usual look). */
    base: ItemSprite | null;
    /** The furniture, for `item:` sprites. Results are kept per kind, turn, finish and chair, not per position. */
    item?: Item;
    /** The wall neighbors (N=1, E=2, S=4, W=8), for `tile:wall` and `tile:glass`. */
    mask?: number;
    /** The agent, for `character:` sprites. `tick` counts animation frames 0..7. */
    harness?: string;
    pose?: Pose;
    tick?: number;
};
/** Draws one sprite. Return null to keep the base pack's. */
export type SpriteRenderer = (context: SpriteContext) => ItemSprite | null;
/** An image (URL or data URL, dimmed by itself at night) or code that draws it. */
export type SpriteSource = string | SpriteRenderer;

/** A piece of furniture only this pack has. It takes its size, seats and behavior from the built-in kind it is `like`,
 *  and turns into that kind when the pack is not in use. */
export type CatalogExtension = { id: string; name: string; like: ItemKind; sprite: SpriteSource };

/** Paints everything behind the room, in art pixels, on every frame: keep it to a few blits. */
export type BackdropPainter = (g: CanvasRenderingContext2D, view: { w: number; h: number; hours: number; dark: boolean; sec: number }) => void;
/** A backdrop as data: colors blended top to bottom, with optional stars and grid lines. */
export type BackdropSpec = { colors: readonly string[]; nightColors?: readonly string[]; stars?: string; grid?: string };

/** What holds the room up: a skyscraper, a cloud, ... */
export type OfficeGround = {
    /** How far the sprite reaches past the room, up and to the left (art pixels). */
    pad: number;
    /** Wisps of cloud drift past below the room. */
    wisps?: boolean;
    render(layout: Layout, maxArtY: number, theme: OutsideTheme): Sprite;
};
export type GroundKind = "tower" | "cloud" | "none";

/** The living sky behind the room, following the local clock. */
export type OfficeScene = {
    sky: SkyFamily;
    themes: Record<Scheme, OutsideTheme>;
    /** Painted once a minute. */
    paintSky(w: number, h: number, sky: Sky, theme: OutsideTheme): Sprite;
    /** Drawn every frame between the sky and the clouds. */
    ambience?(g: CanvasRenderingContext2D, w: number, h: number, sky: Sky, sec: number): void;
    /** Cloud strength by how much night it is (0..1); always full without it. */
    cloudFade?(night: number): number;
    ground: OfficeGround | null;
};

export type OfficePack = {
    /** Lowercase letters, digits and dashes. Saved in the user's settings, so never rename it: add an alias. */
    id: string;
    name: string;
    /** Translated name, for packs that ship with the app. */
    nameKey?: MessageKey;
    description?: string;
    author?: string;
    version?: string;
    /** Swatch shown in lists. */
    previewColor?: string;
    /** Other ids this pack answers to. */
    aliases?: readonly string[];
    /** The pack everything left out here comes from (default: the default office). */
    base?: string;

    /** On a pack with its own `kit` the palette only describes it (for exports), nothing is re-inked. */
    palette?: OfficePalette;
    /** After dark. Room colors left out are the day ones put under moonlight; bubble colors carry over. */
    nightPalette?: OfficePalette;
    /** False: the office looks the same in light and dark mode. */
    supportsDayNight?: boolean;
    /** Replaces single sprites by key: `tile:wall`, `item:sofa`, `chair:mesh`, `character:claude`, ... */
    sprites?: Readonly<Record<string, SpriteSource>>;
    catalogExtensions?: readonly CatalogExtension[];
    /** The room for users who never laid out their own, and what Reset goes back to. */
    defaultLayout?: Layout;
    /** Replaces the sky. */
    backdrop?: BackdropPainter | BackdropSpec;
    ground?: GroundKind | OfficeGround;

    /** Code only: a whole set of art, instead of re-inking the base's. */
    kit?: (scheme: Scheme) => Promise<StyleKit>;
    /** Code only: fonts and bubble looks beyond the palette. */
    tokens?: Record<Scheme, Partial<StyleTokens>>;
    /** Code only: a living sky. */
    scene?: OfficeScene;
};

/** A pack that stands on its own, so it can be the one everything falls back to. */
export type RootPack = OfficePack & { kit: NonNullable<OfficePack["kit"]>; tokens: Record<Scheme, StyleTokens>; scene: OfficeScene };

/** What is around the room, ready to draw. */
export type OfficeOutside = { scene: OfficeScene; ground: OfficeGround | null; backdrop: BackdropPainter | null };

/** Extra furniture ready to place: `skin` is what a placed item remembers it by. */
export type CatalogEntry = { skin: string; name: string; like: ItemKind; sprite: SpriteSource };

/** A pack with every gap filled from its base: what the office view draws. */
export type ResolvedOffice = {
    id: string;
    pack: OfficePack;
    dayNight: boolean;
    tokens: Record<Scheme, StyleTokens>;
    lighting: Record<Scheme, string | null>;
    outside: OfficeOutside;
    catalog: readonly CatalogEntry[];
    defaultLayout: Layout | null;
    /** The art, built once per scheme and reused. */
    load(scheme: Scheme): Promise<StyleKit>;
};
