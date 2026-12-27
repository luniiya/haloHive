import { startHappyServer, type HappyMcpSessionClient } from '@/mcp/startHappyServer'
import { resolveNodeBackedMcpServerCommand } from '@/mcp/runtime/resolveNodeBackedMcpServerCommand'
import type { McpServerConfig } from '@/agent'
import type { Credentials } from '@/persistence'
import { isSessionHaloHiveToolsEnabled, type AccountSettings, type ActionsSettingsV1 } from '@halohive/protocol'

function isTruthyEnvFlag(raw: string | undefined): boolean {
  const normalized = (raw ?? '').trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'y'
}

function serializeActionSettingsForEnv(accountSettings: AccountSettings | null | undefined): string | null {
  const actionSettings = accountSettings?.actionsSettingsV1 as ActionsSettingsV1 | undefined
  if (actionSettings) {
    try {
      return JSON.stringify(actionSettings)
    } catch {
      return null
    }
  }

  const actionSettingsEnv = process.env.HALOHIVE_ACTIONS_SETTINGS_V1
  return typeof actionSettingsEnv === 'string' && actionSettingsEnv.length > 0 ? actionSettingsEnv : null
}

function withActionSettingsEnv(config: McpServerConfig, accountSettings?: AccountSettings | null): McpServerConfig {
  const actionSettings = serializeActionSettingsForEnv(accountSettings)
  if (typeof actionSettings !== 'string' || actionSettings.length === 0) {
    return config
  }

  return {
    ...config,
    env: {
      ...(config.env ?? {}),
      HALOHIVE_ACTIONS_SETTINGS_V1: actionSettings,
    },
  }
}

async function resolveHaloHiveMcpServerConfig(
  url: string,
  _commandMode: 'direct-script' | 'current-process',
  accountSettings?: AccountSettings | null,
): Promise<McpServerConfig> {
  const config = await resolveNodeBackedMcpServerCommand({
    distEntrypointSegments: ['backends', 'codex', 'happyMcpStdioBridge.mjs'],
    sourceEntrypointSegments: ['backends', 'codex', 'happyMcpStdioBridge.ts'],
    args: ['--url', url],
    preferSourceEntrypoint: isTruthyEnvFlag(process.env.HALOHIVE_E2E_PROVIDER_USE_CLI_SOURCE_ENTRYPOINT),
  })
  return withActionSettingsEnv(config, accountSettings)
}

export async function createHaloHiveMcpBridge(
  session: HappyMcpSessionClient,
  opts: {
    commandMode?: 'direct-script' | 'current-process'
    credentials?: Credentials | null
    accountSettings?: AccountSettings | null
    requestedPort?: number
    sessionMetadata?: unknown
  } = {},
): Promise<{
  halohiveMcpServer: { url: string; stop: () => void }
  mcpServers: Record<string, McpServerConfig>
}> {
  return createHaloHiveMcpBridgeWithOptions(session, opts)
}

export async function createHaloHiveMcpBridgeWithOptions(
  session: HappyMcpSessionClient,
  opts: {
    commandMode?: 'direct-script' | 'current-process'
    credentials?: Credentials | null
    accountSettings?: AccountSettings | null
    requestedPort?: number
    sessionMetadata?: unknown
  } = {},
): Promise<{
  halohiveMcpServer: { url: string; stop: () => void }
  mcpServers: Record<string, McpServerConfig>
}> {
  if (!isSessionHaloHiveToolsEnabled(opts.sessionMetadata ?? session.getMetadataSnapshot?.())) {
    return { halohiveMcpServer: { url: '', stop: () => {} }, mcpServers: {} }
  }
  const halohiveMcpServer = await startHappyServer(session, {
    credentials: opts.credentials ?? null,
    accountSettings: opts.accountSettings ?? null,
    ...(typeof opts.requestedPort === 'number' ? { requestedPort: opts.requestedPort } : {}),
  })
  const commandMode = opts.commandMode ?? 'direct-script'
  const mcpServers: Record<string, McpServerConfig> = {
    halohive: await resolveHaloHiveMcpServerConfig(halohiveMcpServer.url, commandMode, opts.accountSettings ?? null),
  }

  return {
    halohiveMcpServer,
    mcpServers,
  }
}
