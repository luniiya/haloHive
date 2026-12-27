import { describe, expect, it, vi } from 'vitest';

// The glyph components themselves don't matter here, only that every concept has one.
vi.mock('@tabler/icons-react-native/*', () => ({ default: () => null }));

import mapping from '../../../../scripts/icons/mapping.tabler.json';
import phosphorMapping from '../../../../scripts/icons/mapping.json';

describe('Tabler icon mapping', () => {
    it('draws every icon name the app can ask for', () => {
        const aliasPrefix = '#alias:';
        const names = new Set<string>([
            ...Object.entries(phosphorMapping).filter(([k]) => !k.startsWith(aliasPrefix)).map(([, v]) => v),
            ...Object.keys(phosphorMapping).filter((k) => k.startsWith(aliasPrefix)).map((k) => k.slice(aliasPrefix.length)),
        ]);
        const missing = [...names].filter((name) => !(name in mapping));
        expect(missing).toEqual([]);
    });
});
