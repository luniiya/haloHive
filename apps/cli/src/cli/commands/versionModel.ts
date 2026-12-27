import type { ServerCliVersion } from './updateModel';

/** The lines `hh version` prints: package version, installed build, and how it compares with the server. */
export function formatVersionLines(params: Readonly<{
  packageVersion: string;
  installedSha256: string | null;
  installedAt: Date | null;
  serverUrl: string;
  server: ServerCliVersion | null;
}>): string[] {
  const installed = params.installedSha256?.trim().toLowerCase() || null;
  const lines = [`hh ${params.packageVersion}`];
  lines.push(
    installed
      ? `build    ${installed.slice(0, 12)}${params.installedAt ? `  (installed ${params.installedAt.toLocaleString()})` : ''}`
      : 'build    unknown (installed before hh update existed; run the install command once)',
  );
  if (!params.server) {
    lines.push(`server   ${params.serverUrl}: could not reach it`);
  } else {
    const built = params.server.builtAt ? `  (built ${new Date(params.server.builtAt).toLocaleString()})` : '';
    lines.push(`server   ${params.server.sha256.slice(0, 12)}${built}`);
    lines.push(installed === params.server.sha256 ? 'up to date' : 'update available: hh update');
  }
  return lines;
}
