/** Aliases kept for old scripts; completion offers only the canonical name. */
const HIDDEN_COMMANDS = new Set(['bridge', 'sessions', 'automations', 'profile', 'self-update', 'completion']);

/** Fish completions for `hh`: one entry per top-level command, offered only as the first argument. */
export function buildFishCompletion(commands: readonly string[]): string {
  const names = [...new Set(commands)].filter((name) => !HIDDEN_COMMANDS.has(name) && /^[a-z][a-z0-9-]*$/.test(name)).sort();
  return [
    '# hh (haloHive) completions, written by `hh completion fish`',
    'complete -c hh -f',
    ...names.map((name) => `complete -c hh -n __fish_use_subcommand -a ${name}`),
    "complete -c hh -s h -l help -d 'Show help'",
    "complete -c hh -n __fish_use_subcommand -s v -l version -d 'Print the hh version'",
    "complete -c hh -n __fish_use_subcommand -l server -r -d 'Use a saved server (name or id)'",
    "complete -c hh -n __fish_use_subcommand -l server-url -r -d 'Use a server by URL'",
    "complete -c hh -n '__fish_seen_subcommand_from update' -l check -d 'Only say whether an update is available'",
    "complete -c hh -n '__fish_seen_subcommand_from terminal' -f -a 'on off'",
    "complete -c hh -n '__fish_seen_subcommand_from completion' -a fish",
    '',
  ].join('\n');
}
