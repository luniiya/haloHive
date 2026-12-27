/** Small argv helpers shared by the headless `auth request|wait|approve` commands. */

export function readFlagValue(args: readonly string[], name: string): string | null {
  for (let i = 0; i < args.length; i += 1) {
    const arg = String(args[i] ?? '');
    if (arg === name) {
      const next = String(args[i + 1] ?? '');
      return next && !next.startsWith('--') ? next : null;
    }
    if (arg.startsWith(`${name}=`)) {
      const value = arg.slice(name.length + 1);
      return value || null;
    }
  }
  return null;
}

/** Parses `--wait-timeout <seconds>` into ms; null when absent. Throws on a bad value. */
export function readWaitTimeoutMs(args: readonly string[]): number | null {
  const present = args.some((arg) => arg === '--wait-timeout' || arg.startsWith('--wait-timeout='));
  if (!present) return null;
  const raw = readFlagValue(args, '--wait-timeout');
  const seconds = Number(raw);
  if (!raw || !Number.isFinite(seconds) || seconds <= 0) {
    throw new Error('Invalid --wait-timeout value (expected a positive number of seconds)');
  }
  return Math.round(seconds * 1000);
}
