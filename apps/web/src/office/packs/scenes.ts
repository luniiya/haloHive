// The surroundings that ship with the app: a skyscraper in the clouds, and the pastel garden sky on its own cloud.

import { CLOUD_PAD, drawGardenSky, gardenBackdrop, renderCloud } from "../gardenRender";
import { hash2, PASTEL_OUTSIDE, PIXEL_OUTSIDE } from "../outsideModel";
import { renderBackdrop, renderSkyscraperFacade } from "../outsideRender";
import { canvas } from "../paint";
import type { BackdropPainter, BackdropSpec, GroundKind, OfficeGround, OfficeScene } from "./types";
import { nightHex } from "./paletteModel";

export const GROUNDS: Record<GroundKind, OfficeGround | null> = {
    tower: { pad: 0, wisps: true, render: renderSkyscraperFacade },
    cloud: { pad: CLOUD_PAD, render: (layout, _maxArtY, theme) => renderCloud(layout, theme.dark) },
    none: null,
};

export const TOWER_SCENE: OfficeScene = { sky: "pixel", themes: PIXEL_OUTSIDE, paintSky: renderBackdrop, ground: GROUNDS.tower };

export const GARDEN_SCENE: OfficeScene = {
    sky: "pastel",
    themes: PASTEL_OUTSIDE,
    paintSky: (w, h, sky) => gardenBackdrop(w, h, sky),
    ambience: drawGardenSky,
    cloudFade: (night) => 1 - Math.min(0.75, night),
    ground: GROUNDS.cloud,
};

const GRID = 16;

/** A painter for a backdrop given as data. The picture is kept until the view or the light changes. */
export function backdropPainter(spec: BackdropSpec): BackdropPainter {
    const night = spec.nightColors ?? spec.colors.map(nightHex);
    let kept: { key: string; img: HTMLCanvasElement } | null = null;
    return (target, { w, h, dark }) => {
        const key = `${w}x${h}:${dark}`;
        if (kept?.key !== key) {
            const { c, g } = canvas(Math.max(1, w), Math.max(1, h));
            const colors = dark ? night : spec.colors;
            const fill = g.createLinearGradient(0, 0, 0, h);
            colors.forEach((color, i) => fill.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), color));
            g.fillStyle = fill;
            g.fillRect(0, 0, w, h);
            if (spec.grid) {
                g.fillStyle = spec.grid;
                for (let x = 0; x < w; x += GRID) g.fillRect(x, 0, 1, h);
                for (let y = 0; y < h; y += GRID) g.fillRect(0, y, w, 1);
            }
            if (spec.stars) {
                g.fillStyle = spec.stars;
                for (let i = 0, n = Math.min(400, Math.round((w * h) / 700)); i < n; i++) {
                    g.globalAlpha = 0.35 + (hash2(i, 3, 211) % 65) / 100;
                    const size = hash2(i, 4, 211) % 9 === 0 ? 2 : 1;
                    g.fillRect(hash2(i, 1, 211) % w, hash2(i, 2, 211) % h, size, size);
                }
            }
            kept = { key, img: c };
        }
        target.drawImage(kept.img, 0, 0);
    };
}
