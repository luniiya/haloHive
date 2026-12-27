// Camera motion for the Hive: how fast a drag was going when the finger lifted, the glide that follows (it slows
// down like a phone's own scrolling), and the short ease that settles a pinch on a whole pixel scale. Pure.

export type Sample = { t: number; x: number; y: number };
export type Vel = { x: number; y: number };

/** Only the last moments of a drag count for its speed, so a drag that stopped before the lift does not glide. */
export const VELOCITY_WINDOW_MS = 100;
/** How quickly a glide slows down (ms for the speed to drop to about a third). Phones use about this. */
export const FRICTION_MS = 325;
/** Slower than this (CSS px per ms) a lift does not glide, and a glide stops. */
export const MIN_SPEED = 0.03;
/** Faster than this is a glitch, not a fling. */
const MAX_SPEED = 8;
/** How long a pinch takes to settle on a whole scale. */
export const SNAP_MS = 140;

/** Keeps the samples a speed is read from: only the recent ones. */
export function addSample(samples: readonly Sample[], s: Sample): Sample[] {
    return [...samples.filter((p) => s.t - p.t <= VELOCITY_WINDOW_MS), s];
}

/**
 * The drag's speed (CSS px per ms) when the finger lifted at `now`, read over the moments before its last move.
 * Zero when the finger had rested before lifting.
 */
export function velocityOf(samples: readonly Sample[], now: number): Vel {
    const end = samples[samples.length - 1];
    if (!end || now - end.t > VELOCITY_WINDOW_MS) return { x: 0, y: 0 };
    const recent = samples.filter((p) => end.t - p.t <= VELOCITY_WINDOW_MS);
    if (recent.length < 2) return { x: 0, y: 0 };
    const first = recent[0]!;
    const last = recent[recent.length - 1]!;
    const span = Math.max(16, last.t - first.t);
    const cap = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));
    return { x: cap((last.x - first.x) / span), y: cap((last.y - first.y) / span) };
}

export const speedOf = (v: Vel) => Math.hypot(v.x, v.y);

/** One step of a glide: how far it moves in `dt` ms and how fast it is going after. */
export function glideStep(v: Vel, dt: number): { dx: number; dy: number; v: Vel } {
    const k = Math.exp(-dt / FRICTION_MS);
    // the exact distance covered while slowing from v to v*k
    const travel = FRICTION_MS * (1 - k);
    return { dx: v.x * travel, dy: v.y * travel, v: { x: v.x * k, y: v.y * k } };
}

/** The scale partway through settling from `from` to `to` (`t` in ms since it started), eased out. */
export function snapScale(from: number, to: number, t: number): number {
    const p = Math.min(1, Math.max(0, t / SNAP_MS));
    return from + (to - from) * (1 - (1 - p) ** 3);
}
