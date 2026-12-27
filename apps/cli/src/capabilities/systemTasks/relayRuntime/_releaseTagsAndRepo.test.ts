import { afterEach, describe, expect, it } from 'vitest';

import { resolveHaloHiveGithubRepo } from './_releaseTagsAndRepo';

describe('resolveHaloHiveGithubRepo', () => {
  const original = process.env.HALOHIVE_GITHUB_REPO;
  afterEach(() => {
    if (original === undefined) delete process.env.HALOHIVE_GITHUB_REPO;
    else process.env.HALOHIVE_GITHUB_REPO = original;
  });

  it('has no default release source', () => {
    delete process.env.HALOHIVE_GITHUB_REPO;
    expect(resolveHaloHiveGithubRepo()).toBe('');
  });

  it('uses the configured repo', () => {
    process.env.HALOHIVE_GITHUB_REPO = ' me/halohive ';
    expect(resolveHaloHiveGithubRepo()).toBe('me/halohive');
  });
});
