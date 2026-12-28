// Draws a room's floor and wall tiles from a style kit. Shared by the office view and anything else that needs
// the bare room (thumbnails, screenshots).

import { punchHoles } from "./glass";
import { GLASS_WALL, isFloorTile, isWallTile, TILE, tileAt, wallRises, type Layout } from "./officeModel";
import type { StyleKit } from "./styles/types";

/** A wall (or run of walls, front to back) with floor behind it: its face rises over that floor, so it has to be drawn
 *  in depth order with whatever stands there. */
export const standsUp = (l: Layout, c: number, r: number): boolean => {
    if (!isWallTile(tileAt(l, c, r))) return false;
    let back = r - 1;
    while (isWallTile(tileAt(l, c, back))) back--;
    return isFloorTile(tileAt(l, c, back));
};

/** Takes over a piece of a standing wall in row `r`, to draw it once what is behind has been drawn. */
export type Hold = (r: number, draw: () => void) => void;

/** Floors, then walls row by row (a wall's face rises over the tile above). Glass on the room's outside clears
 *  its panes so the sky behind the room canvas shows through; glass inside the room shows the floor behind it. Expects `g` scaled to art pixels.
 *  The corners of a back wall one tile deep are raised to the height of its face.
 *  With `hold`, standing walls are handed over instead of drawn. */
export function paintTiles(g: CanvasRenderingContext2D, layout: Layout, k: StyleKit, hold?: Hold) {
    for (let r = 0; r < layout.rows; r++)
        for (let c = 0; c < layout.cols; c++) {
            const tile = tileAt(layout, c, r);
            if (isFloorTile(tile)) g.drawImage(k.floor(tile, c, r).img, c * TILE, r * TILE);
        }
    const isWall = (c: number, r: number) => isWallTile(tileAt(layout, c, r));
    for (let r = 0; r < layout.rows; r++)
        for (let c = 0; c < layout.cols; c++) {
            const tile = tileAt(layout, c, r);
            if (!isWallTile(tile)) continue;
            const art = (m: number, face: boolean) => (tile === GLASS_WALL ? k.glassWall(m, face) : k.wall(m, face));
            const mask = (isWall(c, r - 1) ? 1 : 0) | (isWall(c + 1, r) ? 2 : 0) | (isWall(c, r + 1) ? 4 : 0) | (isWall(c - 1, r) ? 8 : 0);
            const rises = wallRises(layout, c, r - 1);
            // with nothing in front, a piece of a risen wall shows its face like the rest of it
            const face = isFloorTile(tileAt(layout, c, r + 1)) || (rises && !(mask & 4));
            let sp = art(mask, face);
            if (rises && sp.h <= TILE) {
                // seen from above only: one more piece of top brings it level with the face beside it
                const beside = (n: number) => isWall(n, r - 1) || wallRises(layout, n, r - 1);
                g.drawImage(art(4 | (beside(c + 1) ? 2 : 0) | (beside(c - 1) ? 8 : 0), false).img, c * TILE, (r - 1) * TILE);
                sp = art(mask | 1, false);
            }
            const draw = () => {
                const x = c * TILE;
                // glass inside the room: the floor around it runs on under the glass (outside walls show the sky instead)
                const floor = tile === GLASS_WALL ? [tileAt(layout, c, r - 1), tileAt(layout, c - 1, r), tileAt(layout, c + 1, r)].find(isFloorTile) : undefined;
                const inside = floor !== undefined;
                if (inside) g.drawImage(k.floor(floor, c, r).img, x, r * TILE);
                const y = (r + 1) * TILE - sp.h;
                if (!inside) punchHoles(g, sp, x, y);
                g.drawImage(sp.img, x, y);
            };
            if (hold && standsUp(layout, c, r)) hold(r, draw);
            else draw();
        }
}
