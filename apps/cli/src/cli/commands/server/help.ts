import chalk from 'chalk';

import { configuration } from '@/configuration';

export function showServerHelp(): void {
  console.log(`
${chalk.bold('hh server')} - Manage relay profiles

${chalk.bold('Usage:')}
  hh server list
  hh server current
  hh server add [--name <name>] [--server-url <url>] [--public-server-url <url>] [--webapp-url <url>] [--use] [--no-use] [--yes] [--start-daemon] [--install-service]
  hh server use <name-or-id>
  hh server remove <name-or-id> [--force]
  hh server test [<name-or-id>]
  hh server set [--server-id <id>] --server-url <url> [--public-server-url <url>] [--webapp-url <url>]

${chalk.bold('Notes:')}
  • Profiles are stored in ${configuration.settingsFile}
  • Credentials are stored per relay profile under ${configuration.serversDir}
  • Public relay URL is used for QR codes/deep links (defaults to relay URL)
  • add checks the relay answers /v1/version before saving it; --yes saves it without checking
  • Env vars override for one run: HALOHIVE_SERVER_URL / HALOHIVE_PUBLIC_SERVER_URL / HALOHIVE_WEBAPP_URL
`);
}
