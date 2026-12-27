import chalk from 'chalk';

export function showProfilesHelp(): void {
  console.log(`
${chalk.bold('hh profiles')} - Backend profiles

${chalk.bold('Usage:')}
  hh profiles list [--refresh-settings] [--json]

${chalk.bold('Aliases:')}
  hh profile list

${chalk.bold('Notes:')}
  - Use --profile <id-or-name> when starting a session to apply a profile.
  - Run "hh auth login" to see custom profiles saved in your account settings.
`);
}

