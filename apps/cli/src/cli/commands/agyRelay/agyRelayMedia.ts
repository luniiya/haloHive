import { lstat } from 'node:fs/promises';
import { configuration } from '@/configuration';
import type { SessionMediaIngestionSource } from '@/session/sessionMedia/sessionMediaIngestionSource';
import path from 'node:path';
import { SESSION_MEDIA_MESSAGE_META_KIND_V1 } from '@halohive/protocol';
import { persistSessionMediaItem } from '@/session/sessionMedia/persistSessionMediaItem';
import { inferSessionMediaMimeTypeFromName } from '@/session/sessionMedia/sessionMediaMime';
import { DEFAULT_SESSION_MEDIA_TRANSFER_CONFIG } from '@/transfers/sessionMedia/sessionMediaConfig';
import { createTransferPathAllowanceRegistry } from '@/transfers/targets/createTransferPathAllowanceRegistry';
import type { RelayState, RelayToolCall } from './agyRelayModel';

const reads = new Set(['read', 'read_file', 'readfile', 'read-file', 'view_file', 'viewfile', 'view_image']);

export async function relayImageMeta(state: RelayState, call: RelayToolCall) {
  if (!reads.has(call.name.trim().toLowerCase())) return;
  const input = call.input;
  const raw = input.file_path ?? input.filePath ?? input.path ?? input.Path ?? input.AbsolutePath ?? input.absolute_path ?? input.target_file;
  if (typeof raw !== 'string' || !inferSessionMediaMimeTypeFromName(raw)) return;
  const source = path.resolve(state.path, raw);
  const relative = path.relative(state.path, source);
  const file = await lstat(source).catch(() => null);
  if (!file?.isFile() || file.size > configuration.filesUploadMaxFileBytes) return;
  let mediaSource: SessionMediaIngestionSource;
  if (file.size > configuration.filesReadMaxBytes) {
    // The web viewer fetches the entire file through machine readFile.
    const preview = await createPreview(source, configuration.filesReadMaxBytes).catch(() => null);
    if (!preview) return;
    mediaSource = preview;
  } else {
    if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) return;
    mediaSource = { kind: 'local-file', path: source };
  }

  const result = await persistSessionMediaItem({
    workingDirectory: state.path,
    pathAllowanceRegistry: createTransferPathAllowanceRegistry(),
    config: { ...DEFAULT_SESSION_MEDIA_TRANSFER_CONFIG, workspaceRelativeDir: '.halohive/media' },
    input: {
      sessionId: state.sessionId, messageLocalId: call.callId, role: 'output', category: 'tool-artifact',
      source: mediaSource,
      origin: { source: 'tool-output', agentId: 'agy', toolCallId: call.callId },
    },
  }).catch(() => null); // A disappearing screenshot must never block the transcript cursor.
  if (!result?.success) return;
  return { halohive: { kind: SESSION_MEDIA_MESSAGE_META_KIND_V1, payload: { media: [result.item] } } };
}

async function createPreview(source: string, limit: number): Promise<SessionMediaIngestionSource | null> {
  const sharp = (await import('sharp')).default;
  const image = sharp(source).rotate();
  for (const size of [2048, 1280, 768, 384]) {
    const bytes = await image.clone().resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 }).toBuffer();
    if (bytes.length <= limit) {
      return { kind: 'base64', data: bytes.toString('base64'), mimeType: 'image/webp', suggestedName: path.parse(source).name + '.webp' };
    }
  }
  return null;
}
