import { z } from 'zod';
import { lazySchema } from '../../lazySchema.js';

export const ToolNormalizationProtocolSchema = lazySchema(() => z.enum(['acp', 'codex', 'claude']));
export type ToolNormalizationProtocol = z.infer<typeof ToolNormalizationProtocolSchema>;

export const ToolHaloHiveMetaV2Schema = lazySchema(() => z.object({
  v: z.literal(2),
  protocol: ToolNormalizationProtocolSchema,
  provider: z.string(),
  rawToolName: z.string(),
  // Forward-compatible: providers/normalizers may emit new canonical tool names
  // before the protocol package is updated. Keep this permissive and validate
  // against KnownCanonicalToolNameV2Schema only where needed (e.g. renderer registry).
  canonicalToolName: z.string().min(1),
}).passthrough());

export type ToolHaloHiveMetaV2 = z.infer<typeof ToolHaloHiveMetaV2Schema>;

// Legacy alias accepted during the `_happy` -> `_halohive` migration window.
export const ToolHappyMetaV2Schema = ToolHaloHiveMetaV2Schema;
export type ToolHappyMetaV2 = ToolHaloHiveMetaV2;

export const ToolEnvelopeMetaContainerV2Schema = lazySchema(() => z.object({
  _halohive: ToolHaloHiveMetaV2Schema.optional(),
  _happy: ToolHappyMetaV2Schema.optional(),
}).passthrough());

export function resolveToolEnvelopeMetaV2(value: unknown): ToolHaloHiveMetaV2 | null {
  const parsed = ToolEnvelopeMetaContainerV2Schema.safeParse(value);
  if (!parsed.success) return null;

  // Canonical key wins if both are present.
  const meta = parsed.data._halohive ?? parsed.data._happy;
  return meta ?? null;
}
