const flagsWithRequiredValue = new Set<string>([
    '--add-dir',
    '--agent',
    '--agents',
    '--allowedTools',
    '--allowed-tools',
    '--append-system-prompt',
    '--betas',
    '--debug-file',
    '--disallowedTools',
    '--disallowed-tools',
    '--effort',
    '--fallback-model',
    '--file',
    '--input-format',
    '--json-schema',
    '--max-budget-usd',
    '--max-turns',
    '--mcp-config',
    '--model',
    '--name',
    '-n',
    '--output-format',
    '--permission-mode',
    '--print',
    '-p',
    '--plugin-dir',
    '--plugin-url',
    '--remote-control-session-name-prefix',
    '--session-id',
    '--setting-sources',
    '--settings',
    '--system-prompt',
    '--tools',
]);

const flagsWithOptionalValue = new Set<string>(['--resume', '-r']);

export function claudeCliFlagHasRequiredValue(flag: string): boolean {
    return flagsWithRequiredValue.has(flag);
}

export function claudeCliFlagHasOptionalValue(flag: string): boolean {
    return flagsWithOptionalValue.has(flag);
}

export function claudeCliFlagCanConsumeNextArg(flag: string, nextArg: string | undefined): boolean {
    if (nextArg === undefined) return false;
    if (claudeCliFlagHasRequiredValue(flag)) return true;
    return claudeCliFlagHasOptionalValue(flag) && !nextArg.startsWith('-');
}

// Claude Code declares these as `<values...>`: they take every following token up to the next
// flag, so `--allowedTools Grep Glob` is two tools, not a tool and a prompt.
const variadicFlags = new Set<string>([
    '--add-dir',
    '--allowedTools',
    '--allowed-tools',
    '--betas',
    '--disallowedTools',
    '--disallowed-tools',
    '--file',
    '--mcp-config',
    '--tools',
]);

export function claudeCliFlagIsVariadic(flag: string): boolean {
    return variadicFlags.has(flag);
}

/**
 * How many tokens after `args[index]` (a flag) belong to it, the way Claude Code parses them:
 * a variadic flag takes every following token that is not a flag (at least one), a flag with a
 * required value takes the next token, an optional one takes it unless it is a flag.
 */
export function claudeCliFlagValueCount(args: readonly string[], index: number): number {
    const flag = args[index];
    const next = args[index + 1];
    if (typeof flag !== 'string' || typeof next !== 'string') return 0;
    if (claudeCliFlagIsVariadic(flag)) {
        let count = 1;
        while (index + 1 + count < args.length) {
            const value = args[index + 1 + count];
            if (typeof value !== 'string' || value.startsWith('-')) break;
            count += 1;
        }
        return count;
    }
    return claudeCliFlagCanConsumeNextArg(flag, next) ? 1 : 0;
}
