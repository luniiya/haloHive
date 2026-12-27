export type ClaudeHaloHiveEnvelope = Readonly<{
    kind: string;
    payload: unknown;
}>;

export function readClaudeHaloHiveEnvelope(meta: unknown): ClaudeHaloHiveEnvelope | null {
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
    const record = meta as Record<string, unknown>;
    const halohive = record.halohive;
    if (!halohive || typeof halohive !== 'object' || Array.isArray(halohive)) return null;
    const env = halohive as Record<string, unknown>;
    if (typeof env.kind !== 'string') return null;
    return { kind: env.kind, payload: env.payload };
}
