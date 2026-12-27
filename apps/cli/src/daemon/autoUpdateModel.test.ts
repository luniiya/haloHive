import { describe, expect, it } from 'vitest';

import { AUTO_UPDATE_RETRY_AFTER_FAILURE_MS, decideAutoUpdate, runsFromInstallPrefix } from './autoUpdateModel';

const server = { sha256: 'a'.repeat(64), builtAt: null };
const base = { enabled: true, runningFromInstall: true, installedSha256: 'b'.repeat(64), server, lastAttempt: null, now: 1_000_000 };

describe('decideAutoUpdate', () => {
  it('updates an installed hh when the server serves another build', () => {
    expect(decideAutoUpdate(base)).toBe('update');
    expect(decideAutoUpdate({ ...base, installedSha256: null })).toBe('update');
  });

  it('does nothing when off, up to date, or not an install.sh install', () => {
    expect(decideAutoUpdate({ ...base, enabled: false })).toBe('disabled');
    expect(decideAutoUpdate({ ...base, installedSha256: `${server.sha256}\n` })).toBe('up_to_date');
    expect(decideAutoUpdate({ ...base, runningFromInstall: false })).toBe('not_installed');
  });

  it('does not retry the same build right after an attempt, but does a new one', () => {
    const lastAttempt = { sha256: server.sha256, at: base.now - 60_000 };
    expect(decideAutoUpdate({ ...base, lastAttempt })).toBe('retry_later');
    expect(decideAutoUpdate({ ...base, lastAttempt, now: lastAttempt.at + AUTO_UPDATE_RETRY_AFTER_FAILURE_MS })).toBe('update');
    expect(decideAutoUpdate({ ...base, lastAttempt: { ...lastAttempt, sha256: 'c'.repeat(64) } })).toBe('update');
  });
});

describe('runsFromInstallPrefix', () => {
  it('matches entry scripts under the prefix only', () => {
    expect(runsFromInstallPrefix('/h/.halohive/cli/lib/node_modules/@halohive/cli/bin/hh.mjs', '/h/.halohive/cli/')).toBe(true);
    expect(runsFromInstallPrefix('/h/.halohive/cli-dev/x.mjs', '/h/.halohive/cli')).toBe(false);
    expect(runsFromInstallPrefix(undefined, '/h/.halohive/cli')).toBe(false);
  });
});
