/** The haloHive CLI command. One name on every channel. */
export const HALOHIVE_CLI_COMMAND_NAME = 'hh';

/**
 * One-line installer for the `hh` CLI, served by the haloHive server the machine will connect to,
 * so the CLI always matches that server's version.
 */
export function buildHaloHiveCliInstallCommand(serverUrl: string): string {
    const base = serverUrl.trim().replace(/\/+$/, '');
    return `curl -fsSL ${base}/install.sh | sh`;
}
