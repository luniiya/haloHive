export const ACCOUNT_SESSION_DRAFT_KV_PREFIX = '@halohive/account/session-draft/v1/';
/** Chat workspace files and metadata; owned by `app/chatWorkspaces`, never by the generic KV API. */
export const CHAT_WORKSPACE_KV_PREFIX = '@halohive/chat-ws/v1/';
export const ACCOUNT_SCOPED_KV_MAX_PERSISTED_KEY_UTF8_BYTES = 191;

export type ReservedAccountScopedKvRow = Readonly<{
    kind: 'accountSessionDraft' | 'chatWorkspace';
}>;

export function classifyReservedAccountScopedKvKey(key: string): ReservedAccountScopedKvRow | null {
    if (key.startsWith(ACCOUNT_SESSION_DRAFT_KV_PREFIX)) return { kind: 'accountSessionDraft' };
    if (key.startsWith(CHAT_WORKSPACE_KV_PREFIX)) return { kind: 'chatWorkspace' };
    return null;
}

export function isPublicAccountScopedKvKey(key: string): boolean {
    return classifyReservedAccountScopedKvKey(key) === null;
}
