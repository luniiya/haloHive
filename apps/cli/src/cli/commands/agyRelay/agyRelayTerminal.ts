import path from 'node:path';
import type { Metadata } from '@/api/types';
import { buildTerminalHostHandleFromAttachmentMetadata } from '@/agent/runtime/terminal/attachmentMetadata';
import { validateTmuxSessionIdentifier } from '@/integrations/tmux';
import { createTerminalAttachmentId, removeTerminalAttachmentInfo, writeTerminalAttachmentInfo } from '@/terminal/attachment/terminalAttachmentInfo';

type RelayTerminal = NonNullable<Metadata['terminal']>;

const TMUX_TARGET_FORMAT = '#{socket_path}\t#{session_name}:#{window_index}.#{pane_index}';

/** Attach coordinates from tmux's own answer, or null when `hh attach` could not reach that pane. */
export function parseRelayTerminal(output: string): RelayTerminal | null {
  const [socketPath, target] = output.trim().split('\t');
  if (!socketPath || !target || !validateTmuxSessionIdentifier(target).valid) return null;
  // Attach selects a tmux server with TMUX_TMPDIR, which only reaches `<dir>/tmux-<uid>/default` sockets.
  const serverDir = path.dirname(socketPath);
  if (path.basename(socketPath) !== 'default' || !/^tmux-\d+$/.test(path.basename(serverDir))) return null;
  return { mode: 'tmux', tmux: { target, tmpDir: path.dirname(serverDir) } };
}

/** Ask tmux, because `hh attach` may run from the daemon with another environment than this relay. */
export async function resolveRelayTerminal(target: string, tmux: (args: string[]) => Promise<string>): Promise<RelayTerminal | null> {
  return parseRelayTerminal(await tmux(['display-message', '-p', '-t', target, TMUX_TARGET_FORMAT]));
}

/**
 * Lets `hh attach` find the relayed pane. The user started that pane, so it is recorded as borrowed:
 * stopping the session must never close it. The returned function removes only this relay's own record.
 */
export async function publishRelayTerminal(params: { happyHomeDir: string; sessionId: string; terminal: RelayTerminal }): Promise<() => Promise<void>> {
  const handle = buildTerminalHostHandleFromAttachmentMetadata(params.terminal);
  if (!handle) throw new Error('Relay terminal has no attachable host');
  const attachmentId = createTerminalAttachmentId();
  await writeTerminalAttachmentInfo({ ...params, attachmentId, handle, lifecycle: 'borrowed' });
  return async () => { await removeTerminalAttachmentInfo({ happyHomeDir: params.happyHomeDir, sessionId: params.sessionId, expectedAttachmentId: attachmentId }); };
}
