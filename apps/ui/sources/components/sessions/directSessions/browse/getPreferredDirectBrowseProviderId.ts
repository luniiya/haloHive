import type { DirectSessionsProviderId } from '@halohive/protocol';

export function getPreferredDirectBrowseProviderId(
    providerIds: readonly DirectSessionsProviderId[],
    selectedProviderId: DirectSessionsProviderId | null,
): DirectSessionsProviderId | null {
    if (selectedProviderId && providerIds.includes(selectedProviderId)) return selectedProviderId;
    return providerIds[0] ?? null;
}
