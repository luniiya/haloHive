/** The Hive animates on 250 ms ticks and slow walks, so 30 frames a second look the same as 60 or 120. */
export const FRAME_MS = 1000 / 30;

/**
 * Whether a frame at `now` should be drawn, given when the last one was. A little slack keeps a 60 Hz screen on
 * every second frame instead of jittering between one and three.
 */
export function dueFrame(now: number, lastDrawn: number, frameMs = FRAME_MS): boolean {
    return now - lastDrawn >= frameMs - 4;
}
