import type { ClaudeCompletionEvent } from '../contextCompactionEvents';

/**
 * Local reset has no provider result, so no task_complete marker ever closes the turn the
 * launcher opened for it. Close it here, or the queue keeps every later message behind it.
 */
export async function completeClaudeRemoteClear(
    callbacks: Readonly<{
        onCompletionEvent?: (event: ClaudeCompletionEvent) => void;
        onSessionReset?: () => void;
        onLocalTurnCompleted?: () => void | Promise<void>;
        onReady: () => void | Promise<void>;
    }>,
    acceptPrompt: () => void,
): Promise<void> {
    callbacks.onCompletionEvent?.('Context was reset');
    callbacks.onSessionReset?.();
    acceptPrompt();
    await callbacks.onLocalTurnCompleted?.();
    await callbacks.onReady();
}
