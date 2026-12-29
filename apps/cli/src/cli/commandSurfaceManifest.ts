export type CliCommandSurfaceEntry = Readonly<{
  command: string | null;
  rootHelpLabel?: string;
  rootHelpDescription?: string;
  rootHelpDetail?: string;
  allowTmux: boolean;
}>;

export const RESUME_COMMAND_USAGE = 'hh resume [<session-id-or-prefix>]';

const COMMAND_SURFACE_MANIFEST: readonly CliCommandSurfaceEntry[] = [
  {
    command: null,
    rootHelpLabel: 'halohive [options]',
    rootHelpDescription: 'Start the default backend with mobile control',
    allowTmux: true,
  },
  {
    command: 'agy-relay',
    rootHelpLabel: 'hh agy-relay --tmux <target> --conversation <id>',
    rootHelpDescription: 'Connect an existing Antigravity tmux session',
    allowTmux: false,
  },
  {
    command: 'setup',
    rootHelpLabel: 'hh setup',
    rootHelpDescription: 'Connect this computer to your haloHive account',
    rootHelpDetail: 'choose where your relay lives, then sign in',
    allowTmux: false,
  },
  {
    command: 'auth',
    rootHelpLabel: 'hh auth',
    rootHelpDescription: 'Manage authentication',
    allowTmux: false,
  },
  {
    command: 'automation',
    rootHelpLabel: 'hh automation',
    rootHelpDescription: 'Trigger and manage automations',
    allowTmux: false,
  },
  {
    command: 'mcp',
    rootHelpLabel: 'hh mcp',
    rootHelpDescription: 'Expose the MCP server and manage MCP clients',
    allowTmux: false,
  },
  {
    command: 'codex',
    rootHelpLabel: 'hh codex',
    rootHelpDescription: 'Start Codex mode',
    allowTmux: true,
  },
  {
    command: 'opencode',
    rootHelpLabel: 'hh opencode',
    rootHelpDescription: 'Start OpenCode mode (server-native by default)',
    allowTmux: true,
  },
  {
    command: 'gemini',
    rootHelpLabel: 'hh gemini',
    rootHelpDescription: 'Start Gemini mode (ACP)',
    allowTmux: true,
  },
  {
    command: 'connect',
    rootHelpLabel: 'hh connect',
    rootHelpDescription: 'Connect AI vendor API keys',
    allowTmux: false,
  },
  {
    command: 'notify',
    rootHelpLabel: 'hh notify',
    rootHelpDescription: 'Send push notification',
    allowTmux: false,
  },
  {
    command: 'install',
    rootHelpLabel: 'hh install',
    rootHelpDescription: 'Install provider CLIs and helpers',
    allowTmux: false,
  },
  {
    command: 'usage',
    rootHelpLabel: 'hh usage import',
    rootHelpDescription: 'Import historical usage from local agents',
    allowTmux: false,
  },
  {
    command: 'status',
    rootHelpLabel: 'hh status',
    rootHelpDescription: 'Show system status and recommended repairs',
    allowTmux: false,
  },
  {
    command: 'service',
    rootHelpLabel: 'hh service',
    rootHelpDescription: 'Manage automatic startup',
    rootHelpDetail: 'background services on this computer',
    allowTmux: false,
  },
  {
    command: 'daemon',
    rootHelpLabel: 'hh daemon',
    rootHelpDescription: 'Manage the local daemon process',
    rootHelpDetail: 'started manually or via automatic startup',
    allowTmux: false,
  },
  {
    command: 'chat',
    rootHelpLabel: 'hh chat',
    rootHelpDescription: 'Start, resume or import local chats',
    allowTmux: false,
  },
  {
    command: 'doctor',
    rootHelpLabel: 'hh doctor',
    rootHelpDescription: 'System diagnostics & troubleshooting',
    allowTmux: false,
  },
  {
    command: 'herdr',
    rootHelpLabel: 'hh herdr',
    rootHelpDescription: 'Open Herdr for local terminal sessions',
    allowTmux: false,
  },
  {
    command: 'update',
    rootHelpLabel: 'hh update',
    rootHelpDescription: 'Install the newest hh from your server',
    rootHelpDetail: 'hh update --check only says whether there is one',
    allowTmux: false,
  },
  {
    command: 'version',
    rootHelpLabel: 'hh version',
    rootHelpDescription: 'Show the installed build and whether it is up to date',
    allowTmux: false,
  },
  {
    command: 'terminal',
    rootHelpLabel: 'hh terminal [on|off]',
    rootHelpDescription: 'Let the web app open a terminal here (off by default)',
    allowTmux: false,
  },
  {
    command: 'completion',
    rootHelpLabel: 'hh completion fish',
    rootHelpDescription: 'Print fish completions (install.sh sets them up)',
    allowTmux: false,
  },
  {
    command: 'help',
    allowTmux: false,
  },
  {
    command: 'uninstall',
    allowTmux: false,
  },
  {
    command: 'login',
    allowTmux: false,
  },
  {
    command: 'logout',
    allowTmux: false,
  },
  {
    command: 'attach',
    rootHelpLabel: 'hh attach <session-id>',
    rootHelpDescription: 'Attach a terminal to a running session',
    allowTmux: false,
  },
  {
    command: 'self',
    allowTmux: false,
  },
  {
    command: 'server',
    allowTmux: false,
  },
  {
    command: 'session',
    allowTmux: false,
    rootHelpLabel: 'hh session',
    rootHelpDescription: 'Manage sessions and execution runs',
    rootHelpDetail: 'create scripted sessions with hh session create --help',
  },
  {
    command: 'resume',
    allowTmux: true,
    rootHelpLabel: RESUME_COMMAND_USAGE,
    rootHelpDescription: 'Resume an inactive session',
  },
  {
    // Compatibility alias: intentionally accepted but omitted from root help.
    command: 'sessions',
    allowTmux: false,
  },
  {
    // Compatibility alias: intentionally accepted but omitted from root help.
    command: 'automations',
    allowTmux: false,
  },
];

export function listRootHelpCommands(): readonly CliCommandSurfaceEntry[] {
  return COMMAND_SURFACE_MANIFEST.filter((entry) => typeof entry.rootHelpLabel === 'string');
}

export function isTmuxAllowedCommand(command: string | null | undefined): boolean {
  if (!command) return true;
  const entry = COMMAND_SURFACE_MANIFEST.find((candidate) => candidate.command === command);
  return entry ? entry.allowTmux : true;
}
