import type { SessionEncryptionContext } from '../transport/encryption/sessionEncryptionContext';

import type { HaloHiveReplayDialogItem } from './types';
import { decryptTranscriptReplayCore } from './decryptTranscriptReplayCore';

type RawTranscriptRow = Readonly<{
  seq?: unknown;
  createdAt?: unknown;
  content?: unknown;
}>;

export function decryptTranscriptReplaySlice(params: Readonly<{
  rows: readonly RawTranscriptRow[];
  encryptionKey?: Uint8Array | null;
  encryptionVariant?: SessionEncryptionContext['encryptionVariant'];
  maxTextChars?: number;
  maxDialogItems?: number;
}>): Readonly<{
  dialog: HaloHiveReplayDialogItem[];
  latestSynopsisText: string | null;
  /** Examined rows the decoder could not read; see `decryptTranscriptReplayCore`. */
  unreadableRowCount: number;
}> {
  return decryptTranscriptReplayCore(params);
}
