import type { DeviceAuthRequestInfo } from '@halohive/protocol';

/**
 * What the device approval screen shows.
 * - `enter-code`: no (valid) code yet, ask for one
 * - `loading`: looking the code up
 * - `review`: pending request, Approve / Deny
 * - terminal states after a decision or for a code that cannot be decided anymore
 */
export type DeviceApproveView =
    | Readonly<{ kind: 'enter-code'; invalidCode: boolean }>
    | Readonly<{ kind: 'loading' }>
    | Readonly<{ kind: 'review'; info: DeviceAuthRequestInfo }>
    | Readonly<{ kind: 'approved' }>
    | Readonly<{ kind: 'denied' }>
    | Readonly<{ kind: 'expired' }>
    | Readonly<{ kind: 'already-used' }>
    | Readonly<{ kind: 'not-found' }>
    | Readonly<{ kind: 'error' }>;

/** Turns a looked-up request into the view; an expired-but-pending row counts as expired. */
export function resolveDeviceApproveViewFromInfo(info: DeviceAuthRequestInfo, nowMs: number): DeviceApproveView {
    switch (info.state) {
        case 'pending':
            return info.expiresAt <= nowMs ? { kind: 'expired' } : { kind: 'review', info };
        case 'approved':
        case 'consumed':
            return { kind: 'already-used' };
        case 'denied':
            return { kind: 'denied' };
        case 'expired':
            return { kind: 'expired' };
    }
}

/** Maps a lookup / decision error (`PasswordAuthApiError.code`) to the view. */
export function resolveDeviceApproveViewFromError(code: string): DeviceApproveView {
    switch (code) {
        case 'not-found':
            return { kind: 'not-found' };
        case 'expired':
            return { kind: 'expired' };
        case 'already-decided':
            return { kind: 'already-used' };
        default:
            return { kind: 'error' };
    }
}
