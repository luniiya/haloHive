import { resolveHaloHiveRuntimeContextEnvFromConfiguration } from '@/utils/env/resolveHaloHiveRuntimeContextEnvFromConfiguration';
import { configuration, type ShellBridgeContextEnvMode } from '@/configuration';

export const HALOHIVE_SHELL_BRIDGE_CONTEXT_ENV_KEY = 'HALOHIVE_SHELL_BRIDGE_CONTEXT_ENV';

export function resolveHaloHiveToolsShellBridgeContextEnv(): Record<string, string> {
  const mode: ShellBridgeContextEnvMode = configuration.shellBridgeContextEnvMode;
  if (mode === 'off') return {};

  const contextEnv = resolveHaloHiveRuntimeContextEnvFromConfiguration();
  if (mode === 'full') return contextEnv;

  const homeDir = contextEnv.HALOHIVE_HOME_DIR;
  return typeof homeDir === 'string' && homeDir.trim().length > 0
    ? { HALOHIVE_HOME_DIR: homeDir }
    : {};
}
