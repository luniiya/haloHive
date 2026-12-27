import type { CommandContext } from '@/cli/commandRegistry';
import { buildFishCompletion } from './completionModel';

/** `hh completion fish`: prints fish completions (install.sh writes them to ~/.config/fish/completions/hh.fish). */
export async function handleCompletionCliCommand(context: CommandContext): Promise<void> {
  const shell = context.args[1] ?? '';
  if (shell !== 'fish') {
    console.error('Usage: hh completion fish');
    process.exit(1);
  }
  const { commandRegistry } = await import('@/cli/commandRegistry');
  process.stdout.write(buildFishCompletion(Object.keys(commandRegistry)));
}
