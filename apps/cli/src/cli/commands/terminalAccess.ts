import chalk from 'chalk';

import type { CommandContext } from '@/cli/commandRegistry';
import { checkIfDaemonRunningAndCleanupStaleState } from '@/daemon/controlClient';
import { restartDaemonAndWait } from '@/daemon/restartDaemonAndWait';
import { readTerminalEnabled, resolveMachineConfigPath, writeTerminalEnabled } from '@/settings/machineConfig';

const HELP = [
  'Usage: hh terminal [on|off]',
  '',
  'Whether the web app may open a shell on this computer. Off by default (use ssh for shells).',
  'Saved in ~/.config/halohive/config.toml ([terminal] enabled); hh restarts its daemon to apply it.',
].join('\n');

/** `hh terminal on|off`: turns web terminal access on this machine on or off; no argument prints it. */
export async function handleTerminalAccessCliCommand(context: CommandContext): Promise<void> {
  const arg = context.args[1];
  if (arg === '--help' || arg === '-h') {
    console.log(HELP);
    return;
  }
  if (arg === undefined) {
    const on = readTerminalEnabled();
    console.log(`Web terminal on this computer: ${on ? chalk.yellow('on') : chalk.green('off')}`);
    console.log(chalk.gray(`  ${resolveMachineConfigPath(process.env)}`));
    return;
  }
  if (arg !== 'on' && arg !== 'off') {
    console.error(HELP);
    process.exitCode = 1;
    return;
  }
  const path = writeTerminalEnabled(arg === 'on');
  console.log(`Web terminal ${arg === 'on' ? 'on' : 'off'} (saved in ${path}).`);
  if (process.env.HALOHIVE_DAEMON_TERMINAL_ENABLED?.trim()) {
    console.log(chalk.yellow('Note: HALOHIVE_DAEMON_TERMINAL_ENABLED is set and overrides this file.'));
  }
  await restartRunningDaemonToApply();
}

/** Restarts the daemon, if one runs, so it reads config.toml again. Sessions keep running. */
export async function restartRunningDaemonToApply(): Promise<void> {
  if (!(await checkIfDaemonRunningAndCleanupStaleState().catch(() => false))) return;
  console.log('Restarting the daemon to apply it (sessions keep running) ...');
  const restarted = await restartDaemonAndWait().catch(() => null);
  const ok = restarted !== null && (typeof restarted === 'boolean' ? restarted : restarted.ok);
  if (!ok) console.log(chalk.yellow('The daemon did not restart; run: hh daemon restart'));
}
