import type { SessionHandoffWorkspaceTransfer } from '@halohive/protocol';

export type SessionHandoffWorkspaceTransferInput = Readonly<
  Omit<SessionHandoffWorkspaceTransfer, 'strategy'> & {
    strategy?: SessionHandoffWorkspaceTransfer['strategy'];
  }
>;
