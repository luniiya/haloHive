/**
 * The row automatic (FIFO) delivery waits on. Blocked rows are parked for the user (retry, send as
 * new, discard), so they no longer hold back the messages behind them; a row still delivering or
 * handed off does, so order is kept while something is in flight.
 */
export function automaticQueueHead<T extends { deliveryState: string | null }>(queued: readonly T[]): T | undefined {
    return queued.find((row) => row.deliveryState !== "blocked");
}
