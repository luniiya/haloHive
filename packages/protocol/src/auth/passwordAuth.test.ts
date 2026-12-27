import { describe, expect, it } from 'vitest';

import { normalizeEmail } from './passwordAuth.js';

describe('normalizeEmail', () => {
  it('trims and lowercases a valid address', () => {
    expect(normalizeEmail('  Lia@Example.COM ')).toBe('lia@example.com');
    expect(normalizeEmail('a.b+c@mail.co.uk')).toBe('a.b+c@mail.co.uk');
  });

  it('rejects things that are not an address', () => {
    for (const bad of ['', '   ', 'lia', 'lia@', '@example.com', 'lia@example', 'li a@example.com', 'lia@exa..mple.com', 42, null]) {
      expect(normalizeEmail(bad)).toBeNull();
    }
  });

  it('rejects an address over the length cap', () => {
    expect(normalizeEmail(`${'a'.repeat(320)}@example.com`)).toBeNull();
  });
});
