import { handleAuthCliCommand } from '@/cli/commands/auth';

import type { CommandContext } from '@/cli/commandRegistry';

/** `hh login [...]` is a shortcut for `hh auth login [...]`. */
export async function handleLoginCliCommand(context: CommandContext): Promise<void> {
  await handleAuthCliCommand({ ...context, args: ['auth', 'login', ...context.args.slice(1)] });
}
