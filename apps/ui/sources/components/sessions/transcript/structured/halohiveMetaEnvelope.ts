import { HaloHiveMetaEnvelopeSchema, type HaloHiveMetaEnvelope } from '@halohive/protocol';

export type { HaloHiveMetaEnvelope };

export function parseHaloHiveMetaEnvelope(meta: unknown, key = 'halohive'): HaloHiveMetaEnvelope | null {
    if (!meta || typeof meta !== 'object') return null;
    const record = meta as Record<string, unknown>;
    const envelope = record[key];
    if (envelope !== undefined && envelope !== null) {
        const parsed = HaloHiveMetaEnvelopeSchema.safeParse(envelope);
        if (parsed.success) return parsed.data;
    }
    if (Object.prototype.hasOwnProperty.call(record, key)) return null;

    // Session-input metadata is the canonical machine contract for generated user messages.
    // Project its recognized event into the existing transcript renderer registry instead of
    // duplicating card-selection logic or storing a second `meta.halohive` envelope.
    if (key !== 'halohive') return null;
    const structuredInput = record.halohiveStructuredInputV1;
    if (!structuredInput || typeof structuredInput !== 'object' || Array.isArray(structuredInput)) return null;
    const completion = (structuredInput as Record<string, unknown>).executionRunCompletion;
    if (completion === undefined) return null;
    return { kind: 'execution_run_completion.v1', payload: completion };
}
