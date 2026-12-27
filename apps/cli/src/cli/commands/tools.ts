import chalk from 'chalk';

import type { CommandContext } from '@/cli/commandRegistry';
import { mapUnknownErrorToControlError } from '@/cli/control/controlErrorMapping';
import type { Credentials } from '@/persistence';
import { readCredentials } from '@/persistence';
import { wantsJson, printJsonEnvelope, writeJsonStdout } from '@/cli/output/jsonEnvelope';
import { bootstrapAccountSettingsContext } from '@/settings/accountSettings/bootstrapAccountSettingsContext';
import { initialMachineMetadata } from '@/daemon/machine/metadata';
import { initializeBackendApiContext } from '@/agent/runtime/initializeBackendApiContext';
import { listBuiltInHaloHiveTools } from '@/agent/tools/halohiveTools/listBuiltInHaloHiveTools';
import { callBuiltInHaloHiveTool } from '@/agent/tools/halohiveTools/callBuiltInHaloHiveTool';
import { resolveCustomHaloHiveToolsContext } from '@/agent/tools/halohiveTools/customMcp/resolveCustomHaloHiveToolsContext';
import {
  listResolvedCustomHaloHiveTools,
  type ResolvedCustomHaloHiveToolWarning,
} from '@/agent/tools/halohiveTools/customMcp/listResolvedCustomHaloHiveTools';
import { callResolvedCustomHaloHiveTool } from '@/agent/tools/halohiveTools/customMcp/callResolvedCustomHaloHiveTool';
import { fail } from '@halohive/cli-common/output';

type BuiltInToolEntry = Awaited<ReturnType<typeof listBuiltInHaloHiveTools>>[number];
type CustomToolEntry = Awaited<ReturnType<typeof listResolvedCustomHaloHiveTools>>['tools'][number];
type ToolCallResult = Awaited<ReturnType<typeof callBuiltInHaloHiveTool>>
  | Awaited<ReturnType<typeof callResolvedCustomHaloHiveTool>>;

export type ToolsCommandDeps = Readonly<{
  readCredentials: () => Promise<Credentials | null>;
  initializeBackendApiContext: typeof initializeBackendApiContext;
  bootstrapAccountSettingsContext: typeof bootstrapAccountSettingsContext;
  listBuiltInHaloHiveTools: () => Promise<ReadonlyArray<BuiltInToolEntry>> | ReadonlyArray<BuiltInToolEntry>;
  callBuiltInHaloHiveTool: typeof callBuiltInHaloHiveTool;
  resolveCustomHaloHiveToolsContext: typeof resolveCustomHaloHiveToolsContext;
  listResolvedCustomHaloHiveTools: typeof listResolvedCustomHaloHiveTools;
  callResolvedCustomHaloHiveTool: typeof callResolvedCustomHaloHiveTool;
}>;

function resolveToolsCommandDeps(overrides?: Partial<ToolsCommandDeps>): ToolsCommandDeps {
  return {
    readCredentials,
    initializeBackendApiContext,
    bootstrapAccountSettingsContext,
    listBuiltInHaloHiveTools: async () => listBuiltInHaloHiveTools({ surface: 'cli' }),
    callBuiltInHaloHiveTool,
    resolveCustomHaloHiveToolsContext,
    listResolvedCustomHaloHiveTools,
    callResolvedCustomHaloHiveTool,
    ...overrides,
  };
}

function getFlagValue(args: readonly string[], flag: string): string | null {
  const index = args.indexOf(flag);
  if (index === -1) return null;
  const value = args[index + 1];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requireFlagValue(args: readonly string[], flag: string): string {
  const value = getFlagValue(args, flag);
  if (!value) throw new Error(`Missing required flag: ${flag}`);
  return value;
}

function resolveCommandKind(args: readonly string[]): string {
  const subcommand = String(args[0] ?? '').trim();
  if (subcommand === 'list') return 'tools_list';
  if (subcommand === 'call') return 'tools_call';
  return subcommand ? `tools_${subcommand}` : 'tools_unknown';
}

async function resolveToolsBaseContext(args: readonly string[], deps: ToolsCommandDeps): Promise<{
  credentials: Credentials;
  sessionId: string | null;
  directory: string;
}>;

async function resolveToolsBaseContext(
  args: readonly string[],
  deps: ToolsCommandDeps,
  options: Readonly<{ requireSessionId: true }>,
): Promise<{
  credentials: Credentials;
  sessionId: string;
  directory: string;
}>;

async function resolveToolsBaseContext(
  args: readonly string[],
  deps: ToolsCommandDeps,
  options?: Readonly<{ requireSessionId?: boolean }>,
): Promise<{
  credentials: Credentials;
  sessionId: string | null;
  directory: string;
}> {
  const credentials = await deps.readCredentials();
  if (!credentials) throw new Error('Not authenticated. Run "hh auth login" first.');

  const sessionId = options?.requireSessionId === true
    ? requireFlagValue(args, '--session-id')
    : getFlagValue(args, '--session-id');
  const directory = getFlagValue(args, '--directory') ?? process.cwd();

  return { credentials, sessionId, directory };
}

async function resolveCustomToolsRuntimeContext(args: readonly string[], deps: ToolsCommandDeps): Promise<{
  credentials: Credentials;
  sessionId: string | null;
  directory: string;
  mcpServers: Awaited<ReturnType<typeof resolveCustomHaloHiveToolsContext>>['mcpServers'];
  cleanup: () => void;
}>;

async function resolveCustomToolsRuntimeContext(
  args: readonly string[],
  deps: ToolsCommandDeps,
  options: Readonly<{ requireSessionId: true }>,
): Promise<{
  credentials: Credentials;
  sessionId: string;
  directory: string;
  mcpServers: Awaited<ReturnType<typeof resolveCustomHaloHiveToolsContext>>['mcpServers'];
  cleanup: () => void;
}>;

async function resolveCustomToolsRuntimeContext(
  args: readonly string[],
  deps: ToolsCommandDeps,
  options?: Readonly<{ requireSessionId?: boolean }>,
): Promise<{
  credentials: Credentials;
  sessionId: string | null;
  directory: string;
  mcpServers: Awaited<ReturnType<typeof resolveCustomHaloHiveToolsContext>>['mcpServers'];
  cleanup: () => void;
}> {
  const baseContext = options?.requireSessionId === true
    ? await resolveToolsBaseContext(args, deps, { requireSessionId: true })
    : await resolveToolsBaseContext(args, deps);
  const { credentials, sessionId, directory } = baseContext;
  const { machineId } = await deps.initializeBackendApiContext({
    credentials,
    machineMetadata: initialMachineMetadata,
    ...(wantsJson(args) ? { suppressMachineRegistrationRecoveryLogs: true } : {}),
  });
  const accountSettingsContext = await deps.bootstrapAccountSettingsContext({
    credentials,
    mode: 'blocking',
    refresh: 'force',
  });
  const customContext = await deps.resolveCustomHaloHiveToolsContext({
    credentials,
    accountSettings: accountSettingsContext.settings ?? {},
    machineId,
    directory,
  });

  return { credentials, sessionId, directory, mcpServers: customContext.mcpServers, cleanup: customContext.cleanup };
}

function printHumanToolList(params: Readonly<{
  builtInTools: ReadonlyArray<BuiltInToolEntry>;
  customTools: ReadonlyArray<CustomToolEntry>;
  warnings: ReadonlyArray<ResolvedCustomHaloHiveToolWarning>;
}>): void {
  console.log('halohive');
  for (const tool of params.builtInTools) {
    console.log(`- ${tool.name}: ${tool.description}`);
  }
  const bySource = new Map<string, CustomToolEntry[]>();
  for (const tool of params.customTools) {
    const current = bySource.get(tool.source) ?? [];
    current.push(tool);
    bySource.set(tool.source, current);
  }
  for (const [source, tools] of bySource) {
    console.log(source);
    for (const tool of tools) {
      console.log(`- ${tool.name}: ${tool.description ?? ''}`.trimEnd());
    }
  }
  for (const warning of params.warnings) {
    console.error(chalk.yellow('Warning:'), `Unable to list tools from ${warning.source}: ${warning.error}`);
  }
}

export async function handleToolsCommand(args: string[], overrides?: Partial<ToolsCommandDeps>): Promise<void> {
  const deps = resolveToolsCommandDeps(overrides);
  const json = wantsJson(args);
  const kind = resolveCommandKind(args);
  const subcommand = String(args[0] ?? '').trim();

  try {
    if (subcommand === 'list') {
      const context = await resolveCustomToolsRuntimeContext(args, deps);
      try {
        const builtInTools = await deps.listBuiltInHaloHiveTools();
        const { tools: customTools, warnings } = await deps.listResolvedCustomHaloHiveTools({ mcpServers: context.mcpServers });

        if (json) {
          await printJsonEnvelope({
            ok: true,
            kind,
            data: {
              sources: {
                halohive: builtInTools.map((tool) => ({
                  name: tool.name,
                  title: tool.title,
                  description: tool.description,
                  inputSchema: tool.inputSchema,
                })),
                ...Object.fromEntries(
                  Array.from(
                    customTools.reduce((map, tool) => {
                      const list = map.get(tool.source) ?? [];
                      list.push(tool);
                      map.set(tool.source, list);
                      return map;
                    }, new Map<string, CustomToolEntry[]>()),
                  ).map(([source, tools]) => [
                    source,
                    tools.map((tool) => ({
                      name: tool.name,
                      description: tool.description ?? null,
                      inputSchema: tool.inputSchema ?? null,
                    })),
                  ]),
                ),
              },
              warnings,
            },
          });
          return;
        }

        printHumanToolList({ builtInTools, customTools, warnings });
        return;
      } finally {
        context.cleanup();
      }
    }

    if (subcommand === 'call') {
      const source = requireFlagValue(args, '--source');
      const toolName = requireFlagValue(args, '--tool');
      const argsJson = requireFlagValue(args, '--args-json');
      const parsedArgs = JSON.parse(argsJson);

      let result: ToolCallResult;
      if (source === 'halohive') {
        const context = await resolveToolsBaseContext(args, deps, { requireSessionId: true });
        const sessionAgentBridge = args.includes('--session-agent-bridge');
        const toolCallId = sessionAgentBridge ? (getFlagValue(args, '--tool-call-id') ?? '') : '';
        result = await deps.callBuiltInHaloHiveTool({
          credentials: context.credentials,
          sessionId: context.sessionId,
          toolName,
          args: parsedArgs,
          ...(sessionAgentBridge ? { invocation: 'session_agent_bridge' as const } : {}),
          ...(toolCallId ? { toolCallId } : {}),
        });
      } else {
        const context = await resolveCustomToolsRuntimeContext(args, deps, { requireSessionId: true });
        try {
          result = await deps.callResolvedCustomHaloHiveTool({
            source,
            toolName,
            args: parsedArgs,
            mcpServers: context.mcpServers,
          });
        } finally {
          context.cleanup();
        }
      }

      if (json) {
        if (result.ok) {
          await printJsonEnvelope({
            ok: true,
            kind,
            data: {
              source,
              tool: toolName,
              isError: false,
              output: result.result,
            },
          }, { exitCode: 0 });
        } else {
          const candidates = 'candidates' in result && Array.isArray(result.candidates)
            ? result.candidates
            : undefined;
          await printJsonEnvelope({
            ok: false,
            kind,
            error: {
              code: result.errorCode,
              message: result.error,
              ...(candidates ? { candidates } : {}),
            },
          }, { exitCode: 1 });
        }
        return;
      }

      if (!result.ok) throw new Error(result.error);
      await writeJsonStdout(result.result, { pretty: true });
      return;
    }

    throw new Error('Usage: hh tools <list|call> ...');
  } catch (error) {
    if (!json) throw error;
    const mapped = mapUnknownErrorToControlError(error);
    await printJsonEnvelope(
      {
        ok: false,
        kind,
        error: { code: mapped.code, ...(mapped.message ? { message: mapped.message } : {}) },
      },
      { exitCode: mapped.unexpected ? 2 : 1 },
    );
  }
}

export async function handleToolsCliCommand(context: CommandContext): Promise<void> {
  const args = context.args.slice(1);
  const json = wantsJson(args);
  const kind = resolveCommandKind(args);

  try {
    await handleToolsCommand(args);
  } catch (error) {
    if (json) {
      const mapped = mapUnknownErrorToControlError(error);
      await printJsonEnvelope(
        {
          ok: false,
          kind,
          error: { code: mapped.code, ...(mapped.message ? { message: mapped.message } : {}) },
        },
        { exitCode: mapped.unexpected ? 2 : 1 },
      );
      return;
    }

    console.error(fail(error instanceof Error ? error.message : 'Unknown error'));
    if (process.env.DEBUG) console.error(error);
    process.exitCode = typeof process.exitCode === 'number' && process.exitCode > 1 ? process.exitCode : 1;
  }
}
