import { banner, dim, helpFormatter, sectionTitle } from '@halohive/cli-common/output';

import { listRootHelpCommands } from './commandSurfaceManifest';

const HELP_LABEL_WIDTH = 27;

const EXAMPLES = [
  { label: 'hh', description: 'Start session' },
  { label: 'hh session create --help', description: 'Create a scripted session with a model, title, and prompt' },
  { label: 'hh --refresh-settings', description: 'Force-refresh account settings before starting' },
  { label: 'hh --launch-profile <id-or-name>', description: 'Start with a launch profile from your settings' },
  { label: 'hh --auth cs:<id>', description: 'Start with an exact Connected Services profile or pool' },
  { label: 'hh --auth native', description: 'Start with native provider authentication' },
  { label: 'hh opencode --auto', description: 'Automatically approve reads and edits', detail: 'Alias for --permission-mode auto; other tools may still require approval. Use --yolo for full access.' },
  { label: 'hh --yolo', description: 'Start with bypassing permissions', detail: 'hh sugar for --dangerously-skip-permissions' },
  { label: 'hh --chrome', description: 'Enable Chrome browser access for this session' },
  { label: 'hh --no-chrome', description: 'Disable Chrome even if default is on' },
  { label: 'hh --js-runtime bun', description: 'Use bun instead of node to spawn JavaScript-backed CLIs' },
  { label: 'hh login', description: 'Sign this computer in (approve in the web UI, or --password)' },
  { label: 'hh profiles list', description: 'List available backend profiles' },
  { label: 'hh doctor', description: 'Run diagnostics' },
] as const;

export function buildRootHelpText(): string {
  const helpEntries = listRootHelpCommands();
  const usage = helpFormatter.renderRows(
    helpEntries.map((entry) => ({
      label: entry.rootHelpLabel ?? '',
      description: entry.rootHelpDescription ?? '',
      ...(entry.rootHelpDetail ? { detail: entry.rootHelpDetail } : {}),
    })),
    { labelWidth: HELP_LABEL_WIDTH },
  );
  const examples = helpFormatter.renderRows(EXAMPLES, { labelWidth: HELP_LABEL_WIDTH });
  return `
${banner('haloHive', { subtitle: 'Run, watch and steer your coding agents from any device.' })}

${sectionTitle('Usage')}
${usage}

${sectionTitle('Examples')}
${examples}

${sectionTitle('Server selection')} ${dim('(global flags; prefix-only; no persistence)')}
  hh --server <name-or-id> ...
  hh --server-url <url> [--webapp-url <url>] [--public-server-url <url>] ...
`;
}
