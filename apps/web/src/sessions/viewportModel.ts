/** The part of the window that is really visible, as offsets the app shell can be laid out with. */
export interface ViewportBox {
    top: number;
    height: number;
}

/**
 * Where the app shell goes. Null while the reader has pinch-zoomed in: the visual viewport is then a small
 * window onto the page, and the shell must keep its full size under it.
 */
export function viewportBox(vv: { height: number; offsetTop: number; scale: number }): ViewportBox | null {
    if (vv.scale > 1.01 || vv.height <= 0) return null;
    return { top: Math.max(0, vv.offsetTop), height: vv.height };
}
