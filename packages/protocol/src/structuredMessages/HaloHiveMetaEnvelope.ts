import { z } from 'zod';
import { lazySchema } from '../lazySchema.js';

/**
 * Message-level structured meta payload envelope stored under `message.meta.halohive`.
 *
 * UI renderers must Zod-parse `payload` by kind and never deep-merge untrusted objects.
 */
export function createHaloHiveMetaEnvelopeSchema(zod: typeof z) {
  return zod.object({
    kind: zod.string().min(1),
    payload: zod.unknown().optional(),
  });
}

export const HaloHiveMetaEnvelopeSchema = lazySchema(() => createHaloHiveMetaEnvelopeSchema(z));

export type HaloHiveMetaEnvelope = z.infer<typeof HaloHiveMetaEnvelopeSchema>;

