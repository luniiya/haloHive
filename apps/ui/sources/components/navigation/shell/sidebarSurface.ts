/**
 * The floating sidebar card: a rounded panel inset from the window edge, sitting on the same
 * background as the page beside it. Pure values only, so the geometry is testable without rendering.
 */

/** Gap between the card and the window edge, the content sheet, top and bottom. */
export const SIDEBAR_CARD_INSET_PX = 10;
export const SIDEBAR_CARD_RADIUS_PX = 22;
/** Expand/collapse: the card's width and the incoming content's fade share this timing. */
export const SIDEBAR_TRANSITION_MS = 240;
export const SIDEBAR_TRANSITION_EASING = 'cubic-bezier(.2, .8, .2, 1)';

export type SidebarSurfaceColors = Readonly<{
    card: string;
    cardBorder: string;
    cardShadow: string;
}>;

const LIGHT: SidebarSurfaceColors = {
    card: 'rgba(0, 0, 0, 0.02)',
    cardBorder: 'rgba(0, 0, 0, 0.08)',
    cardShadow: '0 10px 30px rgba(0, 0, 0, 0.05)',
};

const DARK: SidebarSurfaceColors = {
    card: 'rgba(255, 255, 255, 0.035)',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    cardShadow: '0 10px 30px rgba(0, 0, 0, 0.3)',
};

export function resolveSidebarSurfaceColors(dark: boolean): SidebarSurfaceColors {
    return dark ? DARK : LIGHT;
}

/** Width the sidebar's content is laid out at inside a sidebar slot of `slotWidthPx`. */
export function resolveSidebarCardContentWidthPx(slotWidthPx: number): number {
    return Math.max(0, Math.round(slotWidthPx) - SIDEBAR_CARD_INSET_PX * 2);
}

export type SidebarPrimaryColors = Readonly<{ fill: string; pressedFill: string; ink: string; shadow: string }>;

/** The sidebar's primary action: black in light mode, white in dark. The UI accent is grayscale. */
export function resolveSidebarPrimaryColors(dark: boolean): SidebarPrimaryColors {
    return dark
        ? { fill: '#f2f2f2', pressedFill: '#d9d9d9', ink: '#111111', shadow: '0 6px 20px rgba(0, 0, 0, 0.4)' }
        : { fill: '#151515', pressedFill: '#333333', ink: '#ffffff', shadow: '0 6px 20px rgba(0, 0, 0, 0.18)' };
}
