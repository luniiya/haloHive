import { cp, rename, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const WINDOWS_TRANSIENT_RENAME_CODES = new Set(['EACCES', 'EBUSY', 'EPERM']);

export async function renameForPublication(
  from,
  to,
  {
    platform = process.platform,
    renameImpl = rename,
    copyImpl = (src, dest) => cp(src, dest, { recursive: true, preserveTimestamps: true }),
    removeImpl = (target) => rm(target, { recursive: true, force: true }),
    waitImpl = wait,
    maxRetries = 8,
  } = {},
) {
  let retry = 0;
  while (true) {
    try {
      await renameImpl(from, to);
      return;
    } catch (error) {
      // rename() can't cross filesystems. Inside Docker that happens to a dir made in an earlier
      // image layer (overlayfs reports EXDEV), so publish by copying and removing the original.
      if (error?.code === 'EXDEV') {
        await copyImpl(from, to);
        await removeImpl(from);
        return;
      }
      if (
        platform !== 'win32'
        || !WINDOWS_TRANSIENT_RENAME_CODES.has(error?.code)
        || retry >= maxRetries
      ) {
        throw error;
      }
      await waitImpl(Math.min(25 * (2 ** retry), 400));
      retry += 1;
    }
  }
}
