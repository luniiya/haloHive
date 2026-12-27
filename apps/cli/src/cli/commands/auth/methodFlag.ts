/**
 * `--method device|password` (`web`, `browser` and `mobile` are accepted as legacy spellings of
 * `device`: every approval now happens in the web UI, phone browsers included).
 */
export function resolveAuthMethodFlag(args: string[]): 'device' | 'password' | null {
  const idx = args.findIndex((a) => a === '--method');
  const withEq = args.find((a) => a.startsWith('--method='));
  if (idx === -1 && !withEq) return null;
  const value = (idx !== -1 ? (args[idx + 1] ?? '') : withEq!.slice('--method='.length)).toString().trim().toLowerCase();
  if (!value) throw new Error('Missing value for --method (expected: device|password)');
  if (value === 'device' || value === 'web' || value === 'browser' || value === 'mobile') return 'device';
  if (value === 'password') return 'password';
  throw new Error(`Invalid --method value: ${value} (expected: device|password)`);
}

export type LoginPasswordFlags = Readonly<{
  password: boolean;
  passwordStdin: boolean;
  username: string | null;
}>;

/**
 * `--password` (boolean), `--password-stdin`, `--username <name>`.
 *
 * The password itself is never accepted on argv (it would land in shell history and `ps`):
 * `--password hunter2` and `--password=hunter2` are refused.
 */
export function resolveLoginPasswordFlags(args: readonly string[]): LoginPasswordFlags {
  if (args.some((a) => a.startsWith('--password=') )) {
    throw new Error('Never pass the password on the command line. Use --password to be prompted, or --password-stdin.');
  }
  const passwordIdx = args.indexOf('--password');
  if (passwordIdx !== -1) {
    const next = args[passwordIdx + 1];
    if (next !== undefined && !next.startsWith('-')) {
      throw new Error('Never pass the password on the command line. Use --password to be prompted, or --password-stdin.');
    }
  }
  const passwordStdin = args.includes('--password-stdin');

  let username: string | null = null;
  const usernameIdx = args.indexOf('--username');
  const usernameEq = args.find((a) => a.startsWith('--username='));
  if (usernameIdx !== -1) {
    const value = String(args[usernameIdx + 1] ?? '').trim();
    if (!value || value.startsWith('-')) throw new Error('Missing value for --username');
    username = value;
  } else if (usernameEq) {
    username = usernameEq.slice('--username='.length).trim() || null;
  }

  return { password: passwordIdx !== -1 || passwordStdin || username !== null, passwordStdin, username };
}
