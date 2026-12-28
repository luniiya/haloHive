import type { ManagedConnectionSupervisor } from '@halohive/connection-supervisor';

import { planReconnect } from './reconnectPlanModel';
import { fetchChanges } from '../changes';
import { serializeAxiosErrorForLog } from '../client/serializeAxiosErrorForLog';
import { handleRequestAuthenticationFailure } from '@/api/connection/requestSupervision/reportRequestOutcomeToSupervisor';
import { readKnownPendingQueueState, type KnownPendingQueueState } from './pendingQueueState';
import type { SessionSnapshotRefreshReasonInput } from './sessionSnapshotRefreshReason';
import { readAccountSettingsVersionFromHint } from '@/settings/accountSettings/accountSettingsVersion';

export type SessionChangesSyncReason =
    | 'connect'
    | 'reconnect';

export type SessionCatchUpRequest = Readonly<{
    afterSeq: number;
    replayPreviouslyObservedMessageIdsForObservation?: boolean;
}>;

export function isV2ChangesSyncEnabled(flagValue: string | undefined): boolean {
    if (!flagValue) return true;
    return ['true', '1', 'yes'].includes(flagValue.toLowerCase());
}

function reportReconnectCatchUpFailure(params: { onDebug: (message: string, data?: unknown) => void }, error: unknown): void {
    params.onDebug('[API] Failed to catch up session messages after reconnect', {
        error: serializeAxiosErrorForLog(error),
    });
}

export async function runSessionChangesSyncOnConnect(params: {
    reason: SessionChangesSyncReason;
    token: string;
    sessionId: string;
    lastObservedMessageSeq: number;
    getAccountId: () => Promise<string | null>;
    readChangesCursor: (accountId: string) => Promise<number>;
    writeChangesCursor: (accountId: string, cursor: number) => Promise<void>;
    catchUpSessionMessages: (request: SessionCatchUpRequest) => Promise<void>;
    syncSessionSnapshotFromServer: (opts: { reason: SessionSnapshotRefreshReasonInput }) => Promise<boolean>;
    applyPendingQueueState?: (state: KnownPendingQueueState) => void;
    refreshAccountSettingsForMinimumVersion?: (settingsVersion: number | null) => Promise<void>;
    connectionSupervisor?: ManagedConnectionSupervisor | null;
    onDebug: (message: string, data?: unknown) => void;
}): Promise<void> {
    const probeReportScope = params.connectionSupervisor?.captureProbeReportScope?.();
    const accountId = await params.getAccountId();
    if (!accountId) return;

    const CHANGES_PAGE_LIMIT = 200;
    const after = await params.readChangesCursor(accountId);
    const result = await fetchChanges({
        token: params.token,
        after,
        limit: CHANGES_PAGE_LIMIT,
        clientKind: 'session-runner',
    });
    if (result.status === 'cursor-gone') {
        let reconnectTranscriptCatchUpSucceeded = true;
        // If the server indicates the cursor is invalid (future cursor or pruned floor),
        // force a snapshot rebuild so we don't miss deletion signals.
        if (params.reason === 'reconnect') {
            try {
                await params.catchUpSessionMessages({
                    afterSeq: params.lastObservedMessageSeq,
                });
            } catch (error) {
                reconnectTranscriptCatchUpSucceeded = false;
                reportReconnectCatchUpFailure(params, error);
            }
        }
        await params.refreshAccountSettingsForMinimumVersion?.(null);
        const snapshotSucceeded = await params.syncSessionSnapshotFromServer({ reason: snapshotReasonForChangesFallback(params.reason) });
        if (reconnectTranscriptCatchUpSucceeded && snapshotSucceeded) {
            await params.writeChangesCursor(accountId, result.currentCursor);
        }
        return;
    }
    if (result.status !== 'ok') {
        if (handleRequestAuthenticationFailure({
            supervisor: params.connectionSupervisor,
            error: result.error,
            hadAuth: true,
            probeReportScope,
        })) {
            return;
        }

        // Backwards compatibility: old servers may not support /v2/changes yet (e.g. 404).
        // On reconnect, fall back to the snapshot-based convergence path.
        if (params.reason === 'reconnect') {
            try {
                await params.catchUpSessionMessages({
                    afterSeq: params.lastObservedMessageSeq,
                });
            } catch (error) {
                reportReconnectCatchUpFailure(params, error);
            }
            await params.syncSessionSnapshotFromServer({ reason: snapshotReasonForChangesFallback(params.reason) });
        }
        return;
    }

    const changes = result.response.changes;
    const nextCursor = result.response.nextCursor;
    const accountSettingsVersions = changes
        .filter((change) => change.kind === 'account' && change.entityId === 'self')
        .map((change) => readAccountSettingsVersionFromHint(change.hint))
        .filter((version): version is number => version !== null);
    const highestAccountSettingsVersion = accountSettingsVersions.length > 0
        ? Math.max(...accountSettingsVersions)
        : null;

    // Establish the authoritative settings projection before publishing any Pending hints from
    // this page. Otherwise a waiter can materialize against stale delivery timing even though the
    // changes cursor itself is not advanced until after settings convergence.
    if (highestAccountSettingsVersion !== null) {
        await params.refreshAccountSettingsForMinimumVersion?.(highestAccountSettingsVersion);
    } else if (params.reason === 'reconnect' || changes.length >= CHANGES_PAGE_LIMIT) {
        await params.refreshAccountSettingsForMinimumVersion?.(null);
    }

    let relevant = false;
    for (const change of changes) {
        if (change.entityId !== params.sessionId || (change.kind !== 'session' && change.kind !== 'share')) continue;
        relevant = true;
        if (change.kind === 'session') {
            const state = readKnownPendingQueueState(change.hint);
            if (state) params.applyPendingQueueState?.(state);
        }
    }

    const plan = planReconnect(params.reason, relevant, changes.length >= CHANGES_PAGE_LIMIT);
    let caughtUp = true;
    if (plan.catchUp) {
        try {
            await params.catchUpSessionMessages({ afterSeq: params.lastObservedMessageSeq });
        } catch (error) {
            caughtUp = false;
            reportReconnectCatchUpFailure(params, error);
        }
    }
    const refreshed = !plan.snapshot || await params.syncSessionSnapshotFromServer({
        reason: snapshotReasonForChangesFallback(params.reason),
    });
    if (caughtUp && refreshed) {
        await params.writeChangesCursor(accountId, nextCursor);
    }
}

function snapshotReasonForChangesFallback(reason: SessionChangesSyncReason): SessionSnapshotRefreshReasonInput {
    return reason === 'connect' ? 'socket-connect-catchup' : 'socket-reconnect-catchup';
}
