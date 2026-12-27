import { describe, expect, it } from 'vitest';

import { decideCliUpdate, parseServerCliVersion, resolveCliInstallPrefix, trimServerUrl } from './updateModel';

const SHA = 'a'.repeat(64);

describe('updateModel', () => {
  it('uses HALOHIVE_CLI_PREFIX, else ~/.halohive/cli like install.sh', () => {
    expect(resolveCliInstallPrefix({ HALOHIVE_CLI_PREFIX: '/opt/hh' }, '/home/u')).toBe('/opt/hh');
    expect(resolveCliInstallPrefix({}, '/home/u')).toBe('/home/u/.halohive/cli');
  });

  it('parses the server version and rejects junk', () => {
    expect(parseServerCliVersion({ sha256: SHA, size: 3, builtAt: 5 })).toEqual({ sha256: SHA, builtAt: 5 });
    expect(parseServerCliVersion({ sha256: SHA })).toEqual({ sha256: SHA, builtAt: null });
    expect(parseServerCliVersion({ sha256: 'nope' })).toBeNull();
    expect(parseServerCliVersion(null)).toBeNull();
  });

  it('updates unless the installed sha256 matches the server', () => {
    const server = { sha256: SHA, builtAt: null };
    expect(decideCliUpdate({ installedSha256: `${SHA.toUpperCase()}\n`, server })).toBe('up_to_date');
    expect(decideCliUpdate({ installedSha256: 'b'.repeat(64), server })).toBe('update');
    expect(decideCliUpdate({ installedSha256: null, server })).toBe('update');
  });

  it('drops trailing slashes from the server URL', () => {
    expect(trimServerUrl(' https://ai.example.com// ')).toBe('https://ai.example.com');
  });
});
