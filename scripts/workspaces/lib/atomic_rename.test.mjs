import { describe, expect, it, vi } from 'vitest';

import { renameForPublication } from './atomic_rename.mjs';

describe('renameForPublication', () => {
  it('falls back to copy + remove when rename crosses filesystems (EXDEV)', async () => {
    const renameImpl = vi.fn(async () => {
      throw Object.assign(new Error('cross-device link not permitted'), { code: 'EXDEV' });
    });
    const copyImpl = vi.fn(async () => {});
    const removeImpl = vi.fn(async () => {});

    await renameForPublication('dist', '.backup.dist', { platform: 'linux', renameImpl, copyImpl, removeImpl });

    expect(copyImpl).toHaveBeenCalledWith('dist', '.backup.dist');
    expect(removeImpl).toHaveBeenCalledWith('dist');
  });

  it('still throws other errors off Windows', async () => {
    const renameImpl = vi.fn(async () => {
      throw Object.assign(new Error('nope'), { code: 'ENOENT' });
    });
    await expect(renameForPublication('a', 'b', { platform: 'linux', renameImpl })).rejects.toThrow('nope');
  });
});
