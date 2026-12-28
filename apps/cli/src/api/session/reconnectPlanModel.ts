import type { SessionChangesSyncReason } from './sessionChangesSyncOnConnect';

export function planReconnect(reason: SessionChangesSyncReason, relevant: boolean, fullPage: boolean) {
    // A full page may omit relevant changes, even on the first connection.
    const snapshot = fullPage || (reason === 'reconnect' && relevant);
    return { snapshot, catchUp: snapshot && reason === 'reconnect' };
}
