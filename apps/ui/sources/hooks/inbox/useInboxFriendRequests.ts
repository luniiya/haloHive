import type { useFriendRequests } from '@/sync/domains/state/storage';

// The friends system was removed; the inbox never shows friend requests.
// TODO(cleanup): delete the inbox friends section and this hook with the rest of the friends UI.
type InboxFriendRequests = Readonly<{
    /** Whether the Inbox screen renders the friends section at all. */
    visible: boolean;
    requests: ReturnType<typeof useFriendRequests>;
}>;

const NO_FRIEND_REQUESTS: InboxFriendRequests = { visible: false, requests: [] };

export function useInboxFriendRequestsVisible(): boolean {
    return false;
}

export function useInboxFriendRequests(): InboxFriendRequests {
    return NO_FRIEND_REQUESTS;
}
