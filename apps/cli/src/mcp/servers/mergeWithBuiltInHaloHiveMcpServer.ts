import type { McpServerConfig } from '@/agent';

/**
 * Reserves the `halohive` name for the built-in server, when enabled.
 */
export function mergeWithBuiltInHaloHiveMcpServer(params: Readonly<{
  builtIn: Record<string, McpServerConfig>;
  extra: Record<string, McpServerConfig>;
}>): Record<string, McpServerConfig> {
  const { halohive, ...restBuiltIn } = params.builtIn;
  const { halohive: _ignoredUserHaloHive, ...restExtra } = params.extra;
  return {
    ...restExtra,
    ...restBuiltIn,
    ...(halohive ? { halohive } : {}),
  };
}

