// What shines in the dark office: lamps, the screens of desks somebody sits at, whatever else is switched on.

import { isDeskKind, isFloorTile, itemBottom, sizeOf, tileAt, TILE, WALL, type Layout } from "./officeModel";
import type { Season } from "./seasonModel";
import type { DeskActivity } from "./styles/types";

/** A pool of light in room art pixels. `rgb` + `strength` = what each of its rings adds. */
export type Light = { x: number; y: number; r: number; rgb: string; strength: number; floor: number };

/** The floor tiles a light reaches: those it can see in a straight line (glass lets it through, walls do not). */
export function litTiles(l: Layout, light: Light): { col: number; row: number }[] {
    // seen from the foot of the thing: its shade may well hang in front of the back wall
    const fx = light.x / TILE;
    const fy = light.floor / TILE - 0.5;
    const out: { col: number; row: number }[] = [];
    const reach = light.r / TILE + 1;
    for (let row = Math.floor(fy - reach); row <= fy + reach; row++)
        for (let col = Math.floor(fx - reach); col <= fx + reach; col++) {
            if (!isFloorTile(tileAt(l, col, row))) continue;
            const dx = col + 0.5 - fx;
            const dy = row + 0.5 - fy;
            const steps = Math.ceil(Math.hypot(dx, dy) * 4);
            let clear = true;
            for (let i = 1; i < steps && clear; i++) clear = tileAt(l, Math.floor(fx + (dx * i) / steps), Math.floor(fy + (dy * i) / steps)) !== WALL;
            if (clear) out.push({ col, row });
        }
    return out;
}

const WARM = "255, 168, 92";
const SCREEN = "120, 200, 255";
const NEON = "70, 225, 255";

export function lightsOf(l: Layout, inUse: ReadonlyMap<string, DeskActivity>, season: Season): Light[] {
    const out: Light[] = [];
    for (const it of l.items) {
        const x = (it.col + sizeOf(it).w / 2) * TILE;
        const floor = itemBottom(it) * TILE;
        const on = (inUse.get(it.id) ?? "empty") !== "empty";
        const light = (up: number, r: number, rgb: string, strength: number) => out.push({ x, y: floor - up, r, rgb, strength: strength * 0.8, floor });
        if (it.kind === "lamp") light(18, 46, WARM, 0.075);
        else if (it.kind === "lavaLamp") light(14, 30, "255, 100, 180", 0.075);
        else if (it.kind === "mushroomLamp") light(10, 28, "255, 130, 130", 0.07);
        else if (it.kind === "moonLamp") light(12, 36, "255, 232, 170", 0.07);
        else if (it.kind === "lantern") light(20, 38, "255, 140, 90", 0.075);
        else if (it.kind === "starLamp") light(18, 30, "255, 214, 110", 0.07);
        else if (isDeskKind(it.kind)) {
            // the CEO desk's underglow never goes out; it falls on the floor in front, so the dark desk itself stays dark
            if (it.kind === "ceo_desk") light(-5, 24, NEON, on ? 0.075 : 0.05);
            else if (on) light(18, 22, SCREEN, inUse.get(it.id) === "working" ? 0.085 : 0.05);
        } else if (it.kind === "centerpiece") {
            if (season === "xmas" || season === "halloween" || season === "newyear") light(16, 40, WARM, 0.05);
        } else if (it.kind === "aquarium") light(12, 20, SCREEN, 0.05);
        else if (on && (it.kind === "tv" || it.kind === "arcade")) light(14, 30, SCREEN, 0.07);
    }
    return out;
}

/** Adds the pools of light over the room, in flat rings so they stay pixel art. */
export function drawLights(g: CanvasRenderingContext2D, l: Layout, lights: readonly Light[]) {
    for (const light of lights) {
        g.save();
        g.globalCompositeOperation = "lighter";
        g.beginPath();
        for (const t of litTiles(l, light)) g.rect(t.col * TILE, t.row * TILE, TILE, TILE);
        g.clip();
        g.fillStyle = `rgba(${light.rgb}, ${light.strength})`;
        for (const share of [1, 0.74, 0.5, 0.28]) {
            const r = Math.round(light.r * share);
            // a bit wider than tall: light lying on a floor seen from above
            const tall = Math.round(r * 0.82);
            for (let y = -tall; y <= tall; y++) {
                const half = Math.floor(r * Math.sqrt(1 - (y / (tall + 0.5)) ** 2));
                g.fillRect(Math.round(light.x) - half, Math.round(light.y) + y, half * 2, 1);
            }
        }
        g.restore();
    }
}
