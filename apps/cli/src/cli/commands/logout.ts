import { cmd, errorFrame, warn } from '@halohive/cli-common/output';

import { handleAuthCommand } from '@/cli/commands/auth';

import type { CommandContext } from '@/cli/commandRegistry';

export async function handleLogoutCliCommand(_context: CommandContext): Promise<void> {
  console.log(`${warn(`${cmd('hh logout')} is deprecated. Use ${cmd('hh auth logout')} instead.`)}\n`);
  try {
    await handleAuthCommand(['logout']);
  } catch (error) {
    console.error(errorFrame('Sign-out failed', [error instanceof Error ? error.message : 'Unknown error']));
    if (process.env.DEBUG) {
      console.error(error);
    }
    process.exit(1);
  }
}
