// The art an office is drawn from: a token set (colors, font, bubble look) and a kit of sprites, once for light mode
// and once for dark. Office packs (../packs) put these together; layouts never depend on them.

import type { ChairKind, Item } from "../officeModel";
import type { CounterEdges } from "../counterModel";
import type { Hole } from "../glass";
import type { Pose } from "../chibis";
import type { Sprite } from "../paint";

export type Scheme = "light" | "dark";

/** UI tokens, applied as CSS variables on the office (bubbles, labels, the page around the room). */
export type StyleTokens = {
    /** Behind the room (outside the walls). */
    backdrop: string;
    font: string;
    ink: string;
    bubble: string;
    bubbleEdge: string;
    /** Bubble fill and text when an agent needs you. */
    alert: string;
    alertInk: string;
    /** Speech bubble outline: "stepped" pixel corners, or "square" with a shadow below. */
    bubbleShape: "stepped" | "square";
    /** "uppercase" or "none" for bubble text. */
    textCase: string;
    /** Zone name labels. */
    label: string;
    labelInk: string;
};

export type ElevatorParts = {
    /** Warm-lit cab interior drawn behind agents stepping in/out. */
    cab: Sprite;
    /** Left and right sliding door panels, clipped to `(openX, openY, openW, openH)`. */
    doorL: Sprite;
    doorR: Sprite;
    /** Outer bezel + transom with a transparent doorway cutout, drawn over the sliding doors. */
    frame: Sprite;
    openX: number;
    openY: number;
    openW: number;
    openH: number;
    /** Maximum slide distance per door panel in art pixels when fully open. */
    slide: number;
    /** Lit floor-indicator accent color while the doors are open. */
    indicator: string;
};

export type DeskActivity = "empty" | "seated" | "working";

export type ItemSprite = Sprite & {
    /** The same thing with some of its sides running on into a neighbour (kitchen counters). */
    connected?: (edges: CounterEdges) => ItemSprite;
    /** Animated on its own (fish, blinking lights): the overlay runs even when nobody sits there. */
    live?: boolean;
    dx?: number;
    dy?: number;
    /** Optional back layer (e.g. a desk's chair) drawn behind any agent seated at this item. */
    back?: Sprite & { dx?: number; dy?: number };
    /** Optional sliding-door layers for an elevator. */
    elevator?: ElevatorParts;
    /** See-through glass (relative to the sprite): cleared on the room canvas before drawing, so the sky shows. */
    holes?: readonly Hole[];
    /** Optional live overlay painted over the item at its top-left `(x, y)` in art pixels (lamp glow, REC dot, charts). */
    overlay?: (g: CanvasRenderingContext2D, x: number, y: number, tick: number, activity: DeskActivity) => void;
};

/** Art for one style and scheme. Sprites are drawn with their bottom-left corner on the bottom-left of their tiles. */
export type StyleKit = {
    /** 16x16 floor tile for a floor kind (2 work, 3 rest, 4 kitchen). */
    floor(kind: number, col: number, row: number): Sprite;
    /** Wall tile for a 4-bit neighbor mask (N=1, E=2, S=4, W=8 set when that neighbor is a wall). Up to 32 high:
     *  a wall with floor below shows its face, which rises over the tile above; one on the outer edge shows its top. */
    wall(mask: number, floorBelow: boolean): Sprite;
    /** A glass wall tile, same mask and size rules as `wall`. */
    glassWall(mask: number, floorBelow: boolean): Sprite & { holes?: readonly Hole[] };
    /** Furniture art, or null to draw nothing for that kind. `dx`/`dy` shift it. */
    item(item: Item): ItemSprite | null;
    /** Standalone chair art for the Chairs tab in the build panel. */
    chair(kind: ChairKind): Sprite;
    /** An agent in this office's own look, or null for the usual one. */
    character?(harness: string, pose: Pose, tick: number): Sprite | null;
    /** Rows of a wall face taken by its cap (default 5). */
    wallCap?: number;
};
