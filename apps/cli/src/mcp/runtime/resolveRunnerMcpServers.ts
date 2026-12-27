import type { McpServerConfig } from '@/agent';
import { createHaloHiveMcpBridge } from '@/agent/runtime/createHaloHiveMcpBridge';
import type { Credentials } from '@/persistence';
import { logger } from '@/ui/logger';
import {
  readSessionMcpSelectionV1FromMetadata,
  type AccountSettings,
} from '@halohive/protocol';

import { readMcpServersSettingsFromAccountSettings } from '../servers/readMcpServersSettingsFromAccountSettings';
import { resolveManagedSessionMcpSelectionForDirectory } from '../servers/resolveManagedSessionMcpSelectionForDirectory';
import {
  deriveSettingsSecretsKeyForCredentials,
  deriveSettingsSecretsReadKeysForCredentials,
  indexSavedSecretsByIdFromAccountSettings,
} from '../servers/resolveMcpValueRefPlaintext';
import { materializeMcpServerConfigRecord } from '../servers/materializeMcpServerConfigRecord';
import { mergeWithBuiltInHaloHiveMcpServer } from '../servers/mergeWithBuiltInHaloHiveMcpServer';

import type { HappyMcpSessionClient } from '../startHappyServer';

export async function resolveRunnerMcpServers(params: Readonly<{
  session: HappyMcpSessionClient;
  credentials: Credentials;
  accountSettings: AccountSettings | null;
  machineId: string;
  directory: string;
  sessionMetadata?: Readonly<Record<string, unknown>> | null;
  env?: NodeJS.ProcessEnv;
  tmpDir?: string | null;
  commandMode?: NonNullable<Parameters<typeof createHaloHiveMcpBridge>[1]>['commandMode'];
  requestedBuiltInMcpPort?: number;
}>): Promise<Readonly<{
  halohiveMcpServer: { url: string; stop: () => void };
  mcpServers: Record<string, McpServerConfig>;
}>> {
  const env = params.env ?? process.env;
  const accountSettings = params.accountSettings ?? null;

  const builtIn = await createHaloHiveMcpBridge(params.session, {
    commandMode: params.commandMode,
    credentials: params.credentials,
    accountSettings,
    sessionMetadata: params.sessionMetadata ?? params.session.getMetadataSnapshot?.(),
    ...(typeof params.requestedBuiltInMcpPort === 'number'
      ? { requestedPort: params.requestedBuiltInMcpPort }
      : {}),
  });

  if (!accountSettings) {
    return { halohiveMcpServer: builtIn.halohiveMcpServer, mcpServers: builtIn.mcpServers };
  }

  const mcpSettings = readMcpServersSettingsFromAccountSettings(accountSettings);
  const resolvedSelection = resolveManagedSessionMcpSelectionForDirectory({
    settings: mcpSettings,
    machineId: params.machineId,
    directory: params.directory,
    selection: readSessionMcpSelectionV1FromMetadata(params.sessionMetadata ?? null),
  });

  const savedSecretsById = indexSavedSecretsByIdFromAccountSettings(accountSettings);
  const settingsSecretsKey = deriveSettingsSecretsKeyForCredentials(params.credentials);
  const settingsSecretsReadKeys = deriveSettingsSecretsReadKeysForCredentials(params.credentials);

  const materialized = await materializeMcpServerConfigRecord({
    resolved: {
      directory: params.directory,
      strictMode: resolvedSelection.strictMode,
      serversByName: resolvedSelection.selectedServersByName,
    },
    savedSecretsById,
    settingsSecretsKey,
    settingsSecretsReadKeys,
    processEnv: env,
    tmpDir: params.tmpDir ?? null,
    strictMode: mcpSettings.strictMode,
  });

  if (materialized.warnings.length > 0) {
    logger.infoFile('[mcp] Materialization warnings', {
      warningCount: materialized.warnings.length,
      warnings: materialized.warnings.map((w) => ({ serverName: w.serverName, code: w.code, detail: w.detail })),
    });
    for (const warning of materialized.warnings) {
      params.session.sendSessionEvent?.({
        type: 'message',
        message: `MCP server ${warning.serverName} was not started: ${warning.detail}`,
      });
    }
  }

  const merged = mergeWithBuiltInHaloHiveMcpServer({ builtIn: builtIn.mcpServers, extra: materialized.mcpServers });
  return {
    halohiveMcpServer: {
      ...builtIn.halohiveMcpServer,
      stop: () => {
        try { builtIn.halohiveMcpServer.stop(); } finally { materialized.cleanup(); }
      },
    },
    mcpServers: merged,
  };
}
