import { reportBug } from '@/agent/tools/halohiveTools/reportBug';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { getActionSpec, isActionSpecSurfacedOn, type ActionId } from '@halohive/protocol';

import type { Credentials } from '@/persistence';
import { registerHaloHiveMcpResources } from '@/mcp/resources/registerHaloHiveMcpResources';
import { createActionToolExecutorBridge } from '@/agent/tools/halohiveTools/createActionToolExecutorBridge';
import { createChangeTitleToolHandler } from '@/agent/tools/halohiveTools/createChangeTitleToolHandler';
import { createStartExecutionRunToolHandler } from '@/agent/tools/halohiveTools/createStartExecutionRunToolHandler';
import { isActionEnabledByEnv, readActionsSettingsFromEnv } from '@/settings/actionsSettings';
import { registerHaloHiveMcpBuiltInTools } from '@/mcp/server/registerHaloHiveMcpBuiltInTools';
import { createCliActionExecutorHarness } from '@/session/actions/createCliActionExecutorHarness';
import { resolveSessionEncryptionContextFromCredentials } from '@/session/transport/encryption/sessionEncryptionContext';

function normalizeId(raw: unknown): string {
  return String(raw ?? '').trim();
}

function readSessionIdFromToolArgs(args: unknown): string | null {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
  const sessionId = normalizeId((args as any).sessionId);
  return sessionId || null;
}

export function createExternalMcpServer(params: Readonly<{
  credentials: Credentials;
  defaultSessionId?: string | null;
}>): Readonly<{ mcp: McpServer; toolNames: string[] }> {
  const toolSurface = 'mcp' as const;

  const ctx = resolveSessionEncryptionContextFromCredentials(params.credentials);
  let defaultSessionId: string | null = normalizeId(params.defaultSessionId) || null;

  const { executor } = createCliActionExecutorHarness(
    {
      token: params.credentials.token,
      credentials: params.credentials,
      sessionId: 'cli-global',
      ctx,
    },
    {
      sessionTargetPrimarySet: async ({ sessionId }) => {
        const normalized = typeof sessionId === 'string' && sessionId.trim().length > 0 ? sessionId.trim() : null;
        defaultSessionId = normalized;
        return { ok: true, sessionId: normalized };
      },
      sessionTargetTrackedSet: async ({ sessionIds }) => {
        const trackedSessionIds = Array.isArray(sessionIds)
          ? sessionIds.map((id) => String(id ?? '').trim()).filter(Boolean)
          : [];
        return { ok: true, sessionIds: trackedSessionIds };
      },
    },
  );

  const mcp = new McpServer({
    name: 'haloHive MCP',
    version: '1.0.0',
  });

  registerHaloHiveMcpResources(mcp as any, {
    surface: toolSurface,
    isActionEnabled: (id) => isActionEnabledByEnv(id as any, { surface: toolSurface }),
  });

  const actionsSettings = readActionsSettingsFromEnv();
  const actionToolBridge = createActionToolExecutorBridge({
    executor,
    isActionEnabled: (id) => {
      const spec = getActionSpec(id as any);
      return isActionSpecSurfacedOn(spec, toolSurface) && isActionEnabledByEnv(id as any, { surface: toolSurface });
    },
    surface: toolSurface,
    actionsSettings,
  });

  const { toolNames } = registerHaloHiveMcpBuiltInTools(mcp as any, {
    sessionId: 'cli-global',
    surface: toolSurface,
    actionsSettings,
    resolveSessionId: (toolArgs) => readSessionIdFromToolArgs(toolArgs) ?? defaultSessionId ?? 'cli-global',
    deps: {
      reportBug: async (bug) => await reportBug({ token: params.credentials.token, bug }),
      changeTitle: createChangeTitleToolHandler({
        executor,
        surface: toolSurface,
      }),
      startExecutionRun: createStartExecutionRunToolHandler({ executor, surface: toolSurface }),
      executeActionByToolName: actionToolBridge.executeActionByToolName,
      resolveActionOptions: async (resolverArgs) =>
        await actionToolBridge.resolveActionOptions(
          resolverArgs,
          readSessionIdFromToolArgs(resolverArgs) ?? defaultSessionId ?? 'cli-global',
        ),
      isActionEnabled: actionToolBridge.isActionEnabled,
    },
  });

  return { mcp, toolNames };
}
