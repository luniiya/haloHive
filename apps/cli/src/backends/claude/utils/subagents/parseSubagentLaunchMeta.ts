import { parseSubagentLaunchV1, type SubagentLaunchV1 } from '@halohive/protocol';

import { readClaudeHaloHiveEnvelope } from '@/backends/claude/utils/structuredMessages/readClaudeHaloHiveEnvelope';

export type ClaudeSubagentLaunchMeta = Readonly<{
    payload: SubagentLaunchV1;
}>;

export function parseSubagentLaunchMeta(meta: unknown): ClaudeSubagentLaunchMeta | null {
    const env = readClaudeHaloHiveEnvelope(meta);
    if (!env || env.kind !== 'subagent_launch.v1') return null;
    const payload = parseSubagentLaunchV1(env.payload);
    return payload ? { payload } : null;
}
