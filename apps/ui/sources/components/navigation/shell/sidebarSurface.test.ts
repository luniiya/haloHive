import { describe, expect, it } from 'vitest';

import { resolveSidebarCardContentWidthPx, resolveSidebarPrimaryColors, SIDEBAR_CARD_INSET_PX } from './sidebarSurface';

describe('resolveSidebarCardContentWidthPx', () => {
    it('subtracts the inset on both sides', () => {
        expect(resolveSidebarCardContentWidthPx(320)).toBe(320 - SIDEBAR_CARD_INSET_PX * 2);
    });

    it('never goes negative', () => {
        expect(resolveSidebarCardContentWidthPx(4)).toBe(0);
    });
});

describe('resolveSidebarPrimaryColors', () => {
    it('is black with white ink in light mode and the reverse in dark', () => {
        expect(resolveSidebarPrimaryColors(false)).toMatchObject({ fill: '#151515', ink: '#ffffff' });
        expect(resolveSidebarPrimaryColors(true)).toMatchObject({ fill: '#f2f2f2', ink: '#111111' });
    });
});
