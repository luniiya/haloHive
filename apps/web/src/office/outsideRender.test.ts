// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { OutsideRenderer } from "./outsideRender";
import { TOWER_SCENE } from "./packs/scenes";

it("reuses one sky and ground through 60 fractional scales and restores the ground blit on release", () => {
    const sprite = () => ({ img: document.createElement("canvas"), w: 16, h: 16 });
    const paintSky = vi.fn(sprite);
    const render = vi.fn(sprite);
    const outside = { scene: { ...TOWER_SCENE, paintSky }, ground: { render, pad: 3 }, backdrop: null };
    const layer = document.createElement("div");
    const g = {
        canvas: { width: 800, height: 600 }, setTransform: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(g);
    try {
        const renderer = new OutsideRenderer();
        const params = {
            layout: { cols: 1, rows: 1, tiles: [], items: [] }, outside, dark: false, hours: 12,
            scale: 2, roomDx: 0, roomDy: 0, camPan: { x: 0, y: 0 }, now: 0, reducedMotion: true,
        };
        for (let i = 1; i <= 60; i++) {
            renderer.draw(g, { ...params, zoomGround: layer, roomScale: 2 - i / 100 });
        }
        const img = render.mock.results[0]!.value.img;
        expect(layer.firstChild).toBe(img);
        expect(g.drawImage).not.toHaveBeenCalledWith(img, -3, -3);
        renderer.draw(g, { ...params, roomScale: 1.4 });
        expect(g.drawImage).toHaveBeenCalledWith(img, -3, -3);
        expect(render).toHaveBeenCalledOnce();
        expect(paintSky).toHaveBeenCalledOnce();
    } finally {
        context.mockRestore();
    }
});
