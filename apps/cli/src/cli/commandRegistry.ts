import type { TerminalRuntimeFlags } from '@/terminal/runtime/terminalRuntimeFlags';
import type { Credentials } from '@/persistence';
import type { AccountSettingsContext } from '@/settings/accountSettings/bootstrapAccountSettingsContext';

import { AGENTS, type AgentCatalogEntry } from '@/backends/catalog';

import { handleAgyRelayCommand } from './commands/agyRelay';
import { handleAttachCliCommand } from './commands/attach';
import { handleAutomationCliCommand } from './commands/automation';
import { handleAuthCliCommand } from './commands/auth';
import { handleBugReportCliCommand } from './commands/bugReport';
import { handleCapabilitiesCliCommand } from './commands/capabilities';
import { handleCompletionCliCommand } from './commands/completion';
import { handleConnectCliCommand } from './commands/connect';
import { handleDaemonCliCommand } from './commands/daemon';
import { handleDoctorCliCommand } from './commands/doctor';
import { handleHerdrCliCommand } from './commands/herdr';
import { handleInstallCliCommand } from './commands/install';
import { handleLoginCliCommand } from './commands/login';
import { handleLogoutCliCommand } from './commands/logout';
import { handleMachineCliCommand } from './commands/machine';
import { handleMcpCliCommand } from './commands/mcp';
import { handleNotifyCliCommand } from './commands/notify';
import { handleProfilesCliCommand } from './commands/profiles';
import { handlePluginsCompatibilityCliCommand } from './commands/pluginsCompatibility';
import { handleRelayCliCommand } from './commands/relay';
import { handleResumeCliCommand } from './commands/resume';
import { handleSessionCliCommand } from './commands/session/index';
import { handleServerCliCommand } from './commands/server';
import { handleServiceCliCommand } from './commands/service';
import { handleSelfCliCommand } from './commands/self';
import { handleSelfUpdateCliCommand } from './commands/selfUpdate';
import { handleUpdateCliCommand } from './commands/update';
import { handleVersionCliCommand } from './commands/version';
import { buildRootHelpText } from './buildRootHelpText';
import { handleTerminalAccessCliCommand } from './commands/terminalAccess';
import { handleSetupCliCommand } from './commands/setup';
import { handleStatusCliCommand } from './commands/status';
import { handleToolsCliCommand } from './commands/tools';
import { handleConfiguredAcpCatalogCliCommand } from '@/agent/acp/catalog/configured/handleConfiguredAcpCatalogCliCommand';

export type CommandContext = Readonly<{
  args: string[];
  rawArgv: string[];
  terminalRuntime: TerminalRuntimeFlags | null;
  /** Prepared by implicit profile dispatch and consumed by this invocation's session handler. */
  sessionStart?: Readonly<{ credentials: Credentials; accountSettingsContext: AccountSettingsContext }>;
}>;

export type CommandHandler = (context: CommandContext) => Promise<void>;

function buildAgentCommandRegistry(): Readonly<Record<string, CommandHandler>> {
  const registry: Record<string, CommandHandler> = {};

  for (const entry of Object.values(AGENTS) as AgentCatalogEntry[]) {
    if (!entry.getCliCommandHandler) continue;
    registry[entry.cliSubcommand] = async (context) => {
      const handler = await entry.getCliCommandHandler!();
      await handler(context);
    };
  }

  return registry;
}

export const commandRegistry: Readonly<Record<string, CommandHandler>> = {
  'agy-relay': handleAgyRelayCommand,
  attach: handleAttachCliCommand,
  automation: handleAutomationCliCommand,
  automations: handleAutomationCliCommand,
  'acp-catalog': handleConfiguredAcpCatalogCliCommand,
  auth: handleAuthCliCommand,
  'bug-report': handleBugReportCliCommand,
  capabilities: handleCapabilitiesCliCommand,
  completion: handleCompletionCliCommand,
  // Backwards-compatible alias for the MCP command namespace.
  // Prefer `hh mcp ...` in docs and help output.
  bridge: handleMcpCliCommand,
  connect: handleConnectCliCommand,
  daemon: handleDaemonCliCommand,
  chat: async ({ args }) => {
    const { runChat } = await import('@/chatWorkspaces/chatCommand');
    process.exitCode = await runChat(args.slice(1));
  },
  doctor: handleDoctorCliCommand,
  herdr: handleHerdrCliCommand,
  install: handleInstallCliCommand,
  login: handleLoginCliCommand,
  logout: handleLogoutCliCommand,
  machine: handleMachineCliCommand,
  mcp: handleMcpCliCommand,
  notify: handleNotifyCliCommand,
  plugins: handlePluginsCompatibilityCliCommand,
  profile: handleProfilesCliCommand,
  profiles: handleProfilesCliCommand,
  relay: handleRelayCliCommand,
  resume: handleResumeCliCommand,
  service: handleServiceCliCommand,
  session: handleSessionCliCommand,
  // Backwards-compatible plural alias; keep the singular command canonical in help.
  sessions: handleSessionCliCommand,
  server: handleServerCliCommand,
  self: handleSelfCliCommand,
  'self-update': handleSelfUpdateCliCommand,
  setup: handleSetupCliCommand,
  status: handleStatusCliCommand,
  usage: async ({ args }) => (await import('./commands/usage')).usageCommand(args.slice(1)),
  tools: handleToolsCliCommand,
  update: handleUpdateCliCommand,
  version: handleVersionCliCommand,
  help: async () => {
    console.log(buildRootHelpText());
  },
  terminal: handleTerminalAccessCliCommand,
  ...buildAgentCommandRegistry(),
};
