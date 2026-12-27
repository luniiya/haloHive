const BUILTIN_HALOHIVE_MCP_SERVER_PREFIX = 'mcp__halohive__halohive__';

export function canonicalizeCodexMcpToolName(toolName: string): string {
    const normalized = typeof toolName === 'string' ? toolName.trim() : '';
    if (!normalized) return normalized;
    if (!normalized.startsWith(BUILTIN_HALOHIVE_MCP_SERVER_PREFIX)) return normalized;
    return `mcp__halohive__${normalized.slice(BUILTIN_HALOHIVE_MCP_SERVER_PREFIX.length)}`;
}
