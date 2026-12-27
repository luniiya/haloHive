import type { McpServerConfig } from '@/agent';
import { normalizeCurrentHaloHiveSessionId } from '@/agent/runtime/session/currentSessionIdEnv';
import { DEFAULT_CODEX_HALOHIVE_MCP_TOOL_CALL_TIMEOUT_MS } from '@/configuration';
import { readCodexAppServerStartupRpcTimeoutMs } from './client/codexAppServerRpcTimeout';

const CODEX_HALOHIVE_READ_ONLY_MCP_TOOLS = [
    'execution_run_get',
    'execution_run_list',
    'execution_run_wait',
] as const;

function quoteTomlString(value: string): string {
    return JSON.stringify(value);
}

function serializeTomlStringArray(values: readonly string[]): string {
    return `[${values.map((value) => quoteTomlString(value)).join(',')}]`;
}

function serializeTomlInlineTable(values: Readonly<Record<string, string>>): string {
    const entries = Object.entries(values)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, value]) => `${key}=${quoteTomlString(value)}`);
    return `{${entries.join(',')}}`;
}

function sanitizeServerKeyFragment(name: string): string {
    const normalized = name
        .trim()
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return normalized.length > 0 ? normalized : 'server';
}

function assignInjectedServerKeys(serverNames: readonly string[]): Map<string, string> {
    const assigned = new Map<string, string>();
    const usedKeys = new Set<string>();

    for (const serverName of [...serverNames].sort((left, right) => left.localeCompare(right))) {
        // Prefer stable, prompt-friendly keys for our own built-in haloHive MCP servers.
        // This keeps Codex tool names aligned with the canonical system-prompt guidance
        // (e.g. `mcp__halohive__change_title`) and avoids awkward double-prefix names like
        // `halohive__halohive` for the internal haloHive server.
        if ((serverName === 'halohive' || serverName === 'happy') && !usedKeys.has(serverName)) {
            usedKeys.add(serverName);
            assigned.set(serverName, serverName);
            continue;
        }

        const baseKey = `halohive__${sanitizeServerKeyFragment(serverName)}`;
        let candidate = baseKey;
        let suffix = 2;
        while (usedKeys.has(candidate)) {
            candidate = `${baseKey}_${suffix}`;
            suffix += 1;
        }
        usedKeys.add(candidate);
        assigned.set(serverName, candidate);
    }

    return assigned;
}

export function buildCodexAppServerConfigOverrides(
    mcpServers: Readonly<Record<string, McpServerConfig>>,
    options: Readonly<{
        halohiveSessionId?: string;
        halohiveMcpToolCallTimeoutMs?: number;
        processEnv?: NodeJS.ProcessEnv;
        codexArgs?: readonly string[];
    }> = {},
): string[] {
    const serverNames = Object.keys(mcpServers);
    const injectedKeys = assignInjectedServerKeys(serverNames);
    const overrides: string[] = [];
    // Keep Codex's native configuration values opaque: Codex owns TOML parsing.
    const codexArgs = options.codexArgs ?? [];
    for (let index = 0; index < codexArgs.length; index += 1) {
        const arg = codexArgs[index];
        if (arg === '--') break;
        if (arg === '-c' || arg === '--config') {
            const value = codexArgs[++index];
            if (value === undefined) throw new Error(`Codex ${arg} requires a configuration override`);
            overrides.push(value);
        } else if (arg.startsWith('--config=')) {
            overrides.push(arg.slice('--config='.length));
        } else if (arg.startsWith('-c') && arg.length > 2) {
            overrides.push(arg.slice(arg.startsWith('-c=') ? 3 : 2));
        }
    }

    const hasFirstPartyHaloHiveMcpServer = serverNames.some(
        (serverName) => serverName === 'halohive' || serverName === 'happy',
    );
    const halohiveMcpStartupTimeoutMs = readCodexAppServerStartupRpcTimeoutMs(options.processEnv ?? {});
    if (hasFirstPartyHaloHiveMcpServer) {
        // Recent Codex versions otherwise give optional MCP servers only a short shared grace
        // while building the first turn's tool catalog. Keep haloHive optional, but let its tools
        // use the same bounded startup budget as the app-server connection itself.
        overrides.push(`mcp_optional_startup_grace_ms=${halohiveMcpStartupTimeoutMs}`);
    }

    const halohiveSessionId = normalizeCurrentHaloHiveSessionId(options.halohiveSessionId);
    if (halohiveSessionId) {
        overrides.push(`shell_environment_policy.set.HALOHIVE_SESSION_ID=${quoteTomlString(halohiveSessionId)}`);
    }

    for (const serverName of [...serverNames].sort((left, right) => left.localeCompare(right))) {
        const config = mcpServers[serverName];
        const injectedKey = injectedKeys.get(serverName);
        if (!injectedKey) continue;

        overrides.push(`mcp_servers.${injectedKey}.command=${quoteTomlString(config.command)}`);
        if (Array.isArray(config.args) && config.args.length > 0) {
            overrides.push(`mcp_servers.${injectedKey}.args=${serializeTomlStringArray(config.args)}`);
        }
        if (config.env && Object.keys(config.env).length > 0) {
            overrides.push(`mcp_servers.${injectedKey}.env=${serializeTomlInlineTable(config.env)}`);
        }
        overrides.push(`mcp_servers.${injectedKey}.enabled=true`);
        if (serverName === 'halohive' || serverName === 'happy') {
            overrides.push(`mcp_servers.${injectedKey}.startup_timeout_sec=${halohiveMcpStartupTimeoutMs / 1_000}`);
            const timeoutMs = options.halohiveMcpToolCallTimeoutMs
                ?? DEFAULT_CODEX_HALOHIVE_MCP_TOOL_CALL_TIMEOUT_MS;
            overrides.push(`mcp_servers.${injectedKey}.tool_timeout_sec=${timeoutMs / 1_000}`);
            for (const toolName of CODEX_HALOHIVE_READ_ONLY_MCP_TOOLS) {
                overrides.push(
                    `mcp_servers.${injectedKey}.tools.${toolName}.approval_mode=${quoteTomlString('approve')}`,
                );
            }
        }
    }

    return overrides;
}
