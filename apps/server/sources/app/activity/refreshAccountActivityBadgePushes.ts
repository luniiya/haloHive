// Phone badge pushes (Expo) were removed with the phone app; the web UI sets its own badge
// from session state. No-op kept for its call sites.
// TODO(cleanup): drop the call sites and this file together with the AccountPushToken model.
export async function refreshAccountActivityBadgePushes(_params: Readonly<{ accountIds: ReadonlyArray<string> }>): Promise<void> {}

export async function refreshSessionParticipantBadgePushes(_params: Readonly<{
    badgeAttentionChanged: boolean;
    participantCursors: ReadonlyArray<{ accountId: string }>;
}>): Promise<void> {}
