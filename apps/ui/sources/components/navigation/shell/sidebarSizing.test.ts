import { describe, expect, it } from 'vitest';

import { resolveSidebarDockWidthPx, SIDEBAR_DOCK_MIN_WIDTH_PX } from './sidebarSizing';

describe('resolveSidebarDockWidthPx', () => {
    it('keeps the preferred width whatever the window width', () => {
        expect(resolveSidebarDockWidthPx({ preferredWidthPx: 320, windowWidthPx: 1280 })).toBe(320);
        expect(resolveSidebarDockWidthPx({ preferredWidthPx: 320, windowWidthPx: 2560 })).toBe(320);
    });

    it('clamps to the minimum and to the window-based maximum', () => {
        expect(resolveSidebarDockWidthPx({ preferredWidthPx: 100, windowWidthPx: 1280 })).toBe(SIDEBAR_DOCK_MIN_WIDTH_PX);
        expect(resolveSidebarDockWidthPx({ preferredWidthPx: 5000, windowWidthPx: 1280 })).toBe(640);
    });

    it('falls back to the minimum for a non-finite preference', () => {
        expect(resolveSidebarDockWidthPx({ preferredWidthPx: Number.NaN, windowWidthPx: 1280 })).toBe(SIDEBAR_DOCK_MIN_WIDTH_PX);
    });
});
