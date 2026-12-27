import type { SessionEncryptionContext } from '../transport/encryption/sessionEncryptionContext';

import type { HaloHiveReplayDialogItem } from './types';
import { decryptTranscriptReplayCore } from './decryptTranscriptReplayCore';

type RawTranscriptRow = Readonly<{
  seq?: unknown;
  createdAt?: unknown;
  content?: unknown;
}>;

export function decryptTranscriptTextItems(params: Readonly<{
  rows: readonly RawTranscriptRow[];
  encryptionKey?: Uint8Array;
  encryptionVariant?: SessionEncryptionContext['encryptionVariant'];
  maxTextChars?: number;
  maxDialogItems?: number;
}>): HaloHiveReplayDialogItem[] {
  return decryptTranscriptReplayCore(params).dialog;
}
