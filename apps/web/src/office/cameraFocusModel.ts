// The Hive's close-up: clicking an agent glides the camera in on it, follows it around, and glides back out after.
// Everything is a spring towards a target worked out anew every frame, so walking off, switching agents or a card that
// changes size never needs a case of its own. Pure.

import { clampCam, fitCam, fitScale, maxScale, type Cam, type Cover, type View } from "./cameraModel";

/** How far in a close-up goes, compared to the whole room. */
export const CLOSE_UP = 2.5;
/** How eager the spring is (per second): settled in about a second, without a jerk at the start. */
const SPRING = 10;
/** Close enough to the target to be there: less than a pixel at the edge of a big screen. */
const NEAR = 4e-4;
/** An agent's middle, this far (art px) above its feet. */
export const BODY = 9;
/** A card may cover at most this share of the view, for the framing: past that there is no room left to aim at. */
const MAX_COVER = 0.7;

/** What the camera is busy with. `agentId` null = on its way back out. */
export type Focus = {
    agentId: string | null;
    /** The view to go back to; null = the whole room. */
    saved: Cam | null;
    motion: Motion | null;
};

/** Where the camera looks: the art under the middle of the view, and the scale as a logarithm so zooming feels even. */
type Pose = { u: number; x: number; y: number };
/** A camera on the move: where it looks and how fast that changes (per second). */
export type Motion = { at: Pose; v: Pose };

/** Zooms in on an agent. Coming from another one (or halfway back out) it still returns to the view from before. */
export function focusOn(prev: Focus | null, agentId: string, current: Cam | null): Focus {
    return { agentId, saved: prev ? prev.saved : current, motion: prev?.motion ?? null };
}

/** Heads back out. Without a close-up (the user took the camera) the view stays where the user put it. */
export function unfocus(prev: Focus | null, now: Cam): Focus {
    return prev ? { ...prev, agentId: null } : { agentId: null, saved: now, motion: null };
}

/** Whole device pixels per art pixel, so it is as crisp as any other zoom. Never backs away from a deeper zoom. */
export function closeUpScale(v: View, saved: Cam | null): number {
    return Math.min(maxScale(v), Math.max(Math.round(fitScale(v) * CLOSE_UP), saved ? Math.round(saved.scale) : 0));
}

/** The part of the view a card hides: a strip on the right, or at the bottom when it is as good as full width. */
export function coverOf(view: { left: number; top: number; width: number; height: number }, card: { left: number; top: number; width: number } | null): Cover {
    if (!card || !card.width) return { right: 0, bottom: 0 };
    const strip = (from: number, size: number) => Math.max(0, Math.min(size * MAX_COVER, size - from));
    return card.width > view.width * 0.7 ? { right: 0, bottom: strip(card.top - view.top, view.height) } : { right: strip(card.left - view.left, view.width), bottom: 0 };
}

/** The close-up of a point in the room (art px), in the middle of what the card leaves free. */
export function closeUp(v: View, at: { x: number; y: number }, saved: Cam | null): Cam {
    const scale = closeUpScale(v, saved);
    const k = scale / v.dpr;
    return clampCam({ scale, x: (v.w - (v.cover?.right ?? 0)) / 2 - at.x * k, y: (v.h - (v.cover?.bottom ?? 0)) / 2 - at.y * k }, v);
}

/** Where the camera wants to be; `at` = the agent (art px), null while nobody knows where it is. */
export function focusTarget(f: Focus, v: View, at: { x: number; y: number } | null): Cam | null {
    if (f.agentId !== null) return at && closeUp(v, at, f.saved);
    return f.saved ? clampCam(f.saved, v, false) : fitCam(v);
}

const poseOf = (c: Cam, v: View): Pose => ({ u: Math.log(c.scale), x: ((v.w / 2 - c.x) * v.dpr) / c.scale, y: ((v.h / 2 - c.y) * v.dpr) / c.scale });

function camOf(p: Pose, v: View): Cam {
    const scale = Math.exp(p.u);
    return { scale, x: v.w / 2 - (p.x * scale) / v.dpr, y: v.h / 2 - (p.y * scale) / v.dpr };
}

/** One axis of a critically damped spring after `dt` seconds: it never overshoots, and any step size is exact. */
function spring(at: number, v: number, to: number, dt: number): [number, number] {
    const off = at - to;
    const push = v + SPRING * off;
    const fade = Math.exp(-SPRING * dt);
    return [to + (off + push * dt) * fade, (v - SPRING * push * dt) * fade];
}

/**
 * The camera `dt` seconds further towards `target`. `scaled` = the zoom is done (it is then exactly the target's
 * scale), `landed` = so is the rest. `instant` (reduced motion) is there at once.
 */
export function stepFocus(from: Cam, motion: Motion | null, target: Cam, v: View, dt: number, instant = false): { cam: Cam; motion: Motion | null; scaled: boolean; landed: boolean } {
    if (instant) return { cam: target, motion: null, scaled: true, landed: true };
    const to = poseOf(target, v);
    const start = motion ?? { at: poseOf(from, v), v: { u: 0, x: 0, y: 0 } };
    const [u, vu] = spring(start.at.u, start.v.u, to.u, dt);
    const [x, vx] = spring(start.at.x, start.v.x, to.x, dt);
    const [y, vy] = spring(start.at.y, start.v.y, to.y, dt);
    const scaled = Math.abs(u - to.u) < NEAR && Math.abs(vu) < NEAR * SPRING;
    const at = { u: scaled ? to.u : u, x, y };
    const cam = camOf(at, v);
    const still = Math.abs(cam.x - target.x) < 0.5 && Math.abs(cam.y - target.y) < 0.5 && Math.hypot(vx, vy) < 1;
    if (scaled) cam.scale = target.scale;
    return { cam: scaled && still ? target : cam, motion: { at, v: { u: scaled ? 0 : vu, x: vx, y: vy } }, scaled, landed: scaled && still };
}
