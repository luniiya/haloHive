// The office feels the state of the plans: sirens on the back wall once a quota is gone, a full fuel gauge while most of
// the week's quota is still waiting. Anything in between shows nothing at all.

import type { Light } from "./lightsModel";
import { FOOTPRINT, isDoorKind, isFloorTile, isWallTile, itemBottom, sizeOf, tileAt, TILE, WALL, type Layout } from "./officeModel";

export type QuotaMood = { exhausted: boolean; underused7d: boolean };
export const CALM: QuotaMood = { exhausted: false, underused7d: false };

/** `?quota=exhausted` or `?quota=underused` in the address shows that state on this screen, whatever the plans say. */
export function previewQuota(search: string): QuotaMood | null {
    const asked = new URLSearchParams(search).get("quota");
    if (asked === "exhausted") return { exhausted: true, underused7d: false };
    return asked === "underused" ? { exhausted: false, underused7d: true } : null;
}

/** A place on a wall face: its left tile and the row of the wall's foot. */
export type Spot = { col: number; row: number };
export type QuotaSpots = { alarm: Spot | null; gauge: Spot | null; beacons: Spot[] };

/** Tiles a sign or gauge covers side by side. */
export const SIGN_W = 2;
const BEACONS = 3;
const BEACON_GAP = 4;

/** Where the alarm sign, the gauge and the sirens hang: high on the back wall, on bare wall while there is any. */
export function quotaSpots(l: Layout, { exhausted, underused7d }: QuotaMood): QuotaSpots {
    /** How much a tile of wall face is wanted for something else; null where there is no face. */
    const cost = new Map<string, number>();
    const at = (col: number, row: number) => cost.get(`${col},${row}`);
    const faces: Spot[] = [];
    for (let row = 0; row < l.rows; row++)
        for (let col = 0; col < l.cols; col++) {
            if (!isWallTile(tileAt(l, col, row)) || !isFloorTile(tileAt(l, col, row + 1))) continue;
            faces.push({ col, row });
            cost.set(`${col},${row}`, row * 0.2 + (tileAt(l, col, row) === WALL ? 0 : 2));
        }
    if (!faces.length) return { alarm: null, gauge: null, beacons: [] };
    const taken = (col: number, row: number, more: number) => {
        const was = at(col, row);
        if (was !== undefined) cost.set(`${col},${row}`, was + more);
    };
    for (const it of l.items)
        for (let i = 0; i < sizeOf(it).w; i++) {
            // on the wall already, or tall enough to stand in front of it
            if (FOOTPRINT[it.kind].onWall) taken(it.col + i, itemBottom(it) - 1, isDoorKind(it.kind) ? 9 : 5);
            else taken(it.col + i, it.row - 1, 1.5);
        }

    const left = Math.min(...faces.map((f) => f.col));
    const right = Math.max(...faces.map((f) => f.col)) + 1;
    /** The cheapest run of `w` tiles of wall, as near to column `want` as that allows. */
    const pick = (w: number, want: number, ok: (f: Spot) => boolean = () => true) => {
        let best: (Spot & { score: number }) | null = null;
        for (const f of faces) {
            let score = Math.abs(f.col + w / 2 - want) * 0.1;
            for (let i = 0; i < w; i++) score += at(f.col + i, f.row) ?? Infinity;
            if (score < (best?.score ?? Infinity) && ok(f)) best = { ...f, score };
        }
        return best;
    };
    const sign = (): Spot | null => {
        const spot = pick(SIGN_W, (left + right) / 2);
        if (!spot) return null;
        for (let i = 0; i < SIGN_W; i++) taken(spot.col + i, spot.row, 100);
        return { col: spot.col, row: spot.row };
    };
    const alarm = exhausted ? sign() : null;
    const gauge = underused7d ? sign() : null;
    const beacons: Spot[] = [];
    for (let i = 0; exhausted && i < BEACONS; i++) {
        const spot = pick(1, left + ((right - left) * (i + 0.5)) / BEACONS, (f) => beacons.every((b) => Math.abs(b.col - f.col) >= BEACON_GAP));
        // one siren there must be; the others only where they cover nothing
        if (spot && (!beacons.length || spot.score < 5)) beacons.push({ col: spot.col, row: spot.row });
    }
    return { alarm, gauge, beacons };
}

/** One sweep of a siren's beam across the room (ms): slow enough never to flicker. */
export const SWEEP_MS = 2600;

/** Where siren `i`'s beam points at `ms`, from 0 (along the wall to the right) over straight into the room to PI. Neighbours turn
 *  against each other. */
export function beamAngle(ms: number, i: number): number {
    const turn = (ms / SWEEP_MS + i * 0.37) % 1;
    return (i % 2 ? 1 - turn : turn) * Math.PI;
}

/** How bright the alarm is at `ms`, 0 to 1. Steady for somebody who asked for less motion. */
export const alarmPulse = (ms: number, still: boolean) => (still ? 0.6 : 0.5 - 0.5 * Math.cos((ms / SWEEP_MS) * Math.PI * 2));

const RED = "255, 25, 50";
const MINT = "60, 240, 160";

/** The colour both states throw on the wall and the floor around them. */
export function quotaLights(spots: QuotaSpots, ms: number, still: boolean): Light[] {
    const glow = (spot: Spot, w: number, r: number, rgb: string, strength: number): Light => {
        const aura = [1, 0.75, 0.5, 0.28].map((share) => ({ share, rgb, strength }));
        return { x: (spot.col + w / 2) * TILE, y: spot.row * TILE + 4, r, rgb, strength, floor: (spot.row + 2) * TILE, aura };
    };
    const breath = still ? 0.5 : 0.5 - 0.5 * Math.cos((ms / 5200) * Math.PI * 2);
    return [
        ...spots.beacons.map((b) => glow(b, 1, 54, RED, 0.08 + 0.08 * alarmPulse(ms, still))),
        ...(spots.gauge ? [glow(spots.gauge, SIGN_W, 44, MINT, 0.08 + 0.05 * breath)] : []),
    ];
}

/** A green mote over the gauge, relative to its middle in art pixels. */
export type Mote = { x: number; y: number; alpha: number; big: boolean };
const MOTES = 7;
const MOTE_MS = 5200;

/** Motes of spare fuel rising past the gauge, each fading in and out. */
export function motesAt(ms: number, still: boolean): Mote[] {
    return Array.from({ length: MOTES }, (_, i) => {
        const t = ((still ? 0 : ms / MOTE_MS) + i / MOTES) % 1;
        // beside the gauge rather than over its writing
        const side = i % 2 ? 1 : -1;
        return { x: Math.round(side * (19 + ((i * 5) % 9)) + Math.sin(t * 9 + i) * 2), y: Math.round(24 - t * 34), alpha: Math.sin(t * Math.PI), big: i % 3 === 0 };
    });
}
