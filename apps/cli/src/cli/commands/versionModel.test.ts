import { describe, expect, it } from 'vitest';

import { formatVersionLines } from './versionModel';

const sha = 'a'.repeat(64);
const base = { packageVersion: '0.2.22', installedAt: null, serverUrl: 'https://s' };

describe('formatVersionLines', () => {
  it('says up to date when the installed build is the server one', () => {
    const lines = formatVersionLines({ ...base, installedSha256: `${sha}\n`, server: { sha256: sha, builtAt: null } });
    expect(lines[0]).toBe('hh 0.2.22');
    expect(lines[1]).toContain('aaaaaaaaaaaa');
    expect(lines.at(-1)).toBe('up to date');
  });

  it('points at hh update when they differ or the build is unknown', () => {
    const lines = formatVersionLines({ ...base, installedSha256: null, server: { sha256: sha, builtAt: null } });
    expect(lines[1]).toContain('unknown');
    expect(lines.at(-1)).toBe('update available: hh update');
  });

  it('still prints the local build when the server is unreachable', () => {
    const lines = formatVersionLines({ ...base, installedSha256: sha, server: null });
    expect(lines.at(-1)).toContain('could not reach');
  });
});
