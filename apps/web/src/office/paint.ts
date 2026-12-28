// Tiny pixel painter on offscreen canvases. Chibis can use two canvas pixels per office pixel.
// the office view scales it up with smoothing off.

import type { Chibi, Facing, Ink, PixelMap, Pose } from "./chibis";

export type Sprite = { img: HTMLCanvasElement; w: number; h: number };

export function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    return { c, g };
}

export class Painter {
    readonly c: HTMLCanvasElement;
    readonly g: CanvasRenderingContext2D;
    constructor(readonly w: number, readonly h: number) {
        ({ c: this.c, g: this.g } = canvas(w, h));
    }
    rect(x: number, y: number, w: number, h: number, color: string) {
        this.g.fillStyle = color;
        this.g.fillRect(x, y, w, h);
        return this;
    }
    px(x: number, y: number, color: string) {
        return this.rect(x, y, 1, 1, color);
    }
    /** A filled box with a 1px outline and its four corner pixels cut (the pixel "rounded" corner). */
    box(x: number, y: number, w: number, h: number, fill: string, line: string) {
        this.rect(x + 1, y, w - 2, h, line).rect(x, y + 1, w, h - 2, line);
        this.rect(x + 1, y + 1, w - 2, h - 2, fill);
        return this;
    }
    /** Draws a pixel map with a palette (one char per pixel, "." = clear). */
    map(x: number, y: number, map: PixelMap, palette: Record<string, Ink>) {
        const h = map.length;
        const w = Math.max(...map.map((r) => r.length));
        map.forEach((row, j) => {
            for (let i = 0; i < row.length; i++) {
                const ink = palette[row[i]!];
                if (!ink) continue;
                this.px(x + i, y + j, typeof ink === "function" ? ink(i, j, w, h) : ink);
            }
        });
        return this;
    }
    image(img: CanvasImageSource, x = 0, y = 0) {
        this.g.drawImage(img, x, y);
        return this;
    }
    done(): Sprite {
        return { img: this.c, w: this.w, h: this.h };
    }
}

/** A pixel map as a sprite. */
export function mapSprite(map: PixelMap, palette: Record<string, Ink>): Sprite {
    const w = Math.max(...map.map((r) => r.length));
    return new Painter(w, map.length).map(0, 0, map, palette).done();
}

/** Loads an image (resolves once it is decoded). */
export function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`office: could not load ${src}`));
        img.src = src;
    });
}

/** Keep the backing canvas at native resolution and the bounds in office pixels. */
export function chibiSpriteMap(chibi: Chibi, pose: Pose, step: number, facing?: Facing): Sprite {
    const frame = chibi.detail ?? chibi.frame;
    const sprite = mapSprite(frame(pose, step, facing), chibi.palette);
    return chibi.detail ? { img: sprite.img, w: sprite.w / 2, h: sprite.h / 2 } : sprite;
}
