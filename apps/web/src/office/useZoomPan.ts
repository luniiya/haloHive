import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";

import { addSample, MIN_SPEED, SNAP_MS, snapScale, speedOf, velocityOf, glideStep, type Sample, type Vel } from "./camMotionModel";
import { clampCam, fitCam, maxScale, panBy, wheelZoomFactor, zoomAt, zoomShortcut, type Cam, type View } from "./cameraModel";
import { PAN_STREAK_MS } from "@/ui/wheelModel";

import { pastDragThreshold } from "./officeHitModel";

/** Commit once the wheel stream ends, avoiding a canvas resize on every event. */
const WHEEL_IDLE_MS = 120;

type Pt = { x: number; y: number };

/**
 * The camera while a finger moves it (or a glide or pinch is settling): the room is moved straight from here every
 * frame, React only hears about the result once it is done. `null` when nothing is moving.
 */
export type LiveCam = { cam: Cam | null };

/**
 * Explore the office: wheel or pinch to zoom (around the pointer), drag or slide sideways on a trackpad to pan, and a
 * flick keeps it gliding. `dragged` is set when the last press turned into a drag, so the click that ends it can be
 * dropped; `halt` ends whatever is still gliding, for something else to move the camera. `onTake` runs whenever the
 * user moves the camera, so whatever else was moving it lets go.
 */
export function useZoomPan(wrap: RefObject<HTMLElement | null>, camRef: RefObject<{ cam: Cam; view: View }>, setCam: Dispatch<SetStateAction<Cam | null>>, live: RefObject<LiveCam>, onTake: RefObject<() => void>) {
    const dragged = useRef(false);
    const halt = useRef(() => {});
    useEffect(() => {
        const el = wrap.current;
        if (!el) return;
        // The wrapper stays put while the room moves. Read layout once per input
        // frame while still accumulating every delta around its own pointer.
        let bounds: DOMRect | null = null;
        let boundsFrame = 0;
        const local = (e: { clientX: number; clientY: number }): Pt => {
            if (!bounds) {
                bounds = el.getBoundingClientRect();
                boundsFrame = requestAnimationFrame(() => { bounds = null; });
            }
            const r = bounds;
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        };
        const current = () => live.current.cam ?? camRef.current.cam;
        const view = () => camRef.current.view;

        let anim = 0;
        const stopAnim = () => {
            const was = anim !== 0;
            cancelAnimationFrame(anim);
            anim = 0;
            return was;
        };
        /** Hands a finished camera to React; until it renders, camRef already answers with it. */
        const commit = (c: Cam | null) => {
            anim = 0;
            const done = c ? clampCam(c, view(), false) : fitCam(view());
            camRef.current = { ...camRef.current, cam: done };
            live.current.cam = null;
            setCam(c && done);
        };
        /** After the last finger lifts: a pinch eases onto a whole scale, a flick glides on and slows down. */
        const settle = (vel: Vel, anchor: Pt) => {
            stopAnim();
            const start = current();
            const target = Math.max(1, Math.min(maxScale(view()), Math.round(start.scale)));
            const snapping = pinched && Math.abs(target - start.scale) > 1e-3;
            let v = !snapping && speedOf(vel) >= MIN_SPEED ? vel : { x: 0, y: 0 };
            if (!snapping && !speedOf(v)) return commit(start);
            const t0 = performance.now();
            let last = t0;
            const tick = (now: number) => {
                const dt = Math.min(50, Math.max(0, now - last));
                last = now;
                const c = current();
                if (snapping) {
                    if (now - t0 >= SNAP_MS) return commit(zoomAt(c, view(), target, anchor.x, anchor.y));
                    live.current.cam = zoomAt(c, view(), snapScale(start.scale, target, now - t0), anchor.x, anchor.y, false);
                } else {
                    const step = glideStep(v, dt);
                    const next = panBy(c, view(), step.dx, step.dy, false);
                    // an edge stops the glide on that axis
                    v = { x: Math.abs(next.x - (c.x + step.dx)) > 0.5 ? 0 : step.v.x, y: Math.abs(next.y - (c.y + step.dy)) > 0.5 ? 0 : step.v.y };
                    if (speedOf(v) < MIN_SPEED) return commit(next);
                    live.current.cam = next;
                }
                anim = requestAnimationFrame(tick);
            };
            anim = requestAnimationFrame(tick);
        };

        // panels laid over the room (the layout editor) keep their own wheel and pointer
        const off = (e: Event) => e.target instanceof Element && !!e.target.closest("[data-no-camera]");
        let wheelIdle = 0;
        let lastPan = -Infinity;
        let keyTarget: Cam | null = null;
        halt.current = () => {
            stopAnim();
            clearTimeout(wheelIdle);
            keyTarget = null;
        };
        // WebKit sends cumulative gesture scales instead of Ctrl+wheel.
        let gestureScale: number | null = null;
        const onGesture = (event: Event) => {
            if (off(event)) return;
            event.preventDefault();
            if (event.type === "gesturestart") {
                gestureScale = current().scale;
            } else if (gestureScale !== null && event.type === "gesturechange") {
                const e = event as MouseEvent & { scale: number };
                halt.current();
                onTake.current();
                const p = local(e);
                live.current.cam = zoomAt(current(), view(), gestureScale * e.scale, p.x, p.y, false);
            } else if (event.type === "gestureend") {
                if (gestureScale !== null && live.current.cam) commit(live.current.cam);
                gestureScale = null;
            }
        };
        const gestures = ["gesturestart", "gesturechange", "gestureend"];
        const onWheel = (e: WheelEvent) => {
            if (off(e)) return;
            e.preventDefault();
            if (gestureScale !== null) return;
            // Keep a sideways slide panning through its momentum tail. Vertical scroll zooms.
            const pan = !e.ctrlKey && !e.metaKey && e.deltaMode === 0 &&
                (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.timeStamp - lastPan < PAN_STREAK_MS);
            lastPan = pan ? e.timeStamp : -Infinity;
            halt.current();
            onTake.current();
            const c = current();
            const p = local(e);
            live.current.cam = pan
                ? panBy(c, view(), -e.deltaX, -e.deltaY, false)
                : zoomAt(c, view(), c.scale * wheelZoomFactor(e, view().h), p.x, p.y, false);
            wheelIdle = window.setTimeout(() => {
                if (live.current.cam && (!pts.size || !dragged.current)) commit(live.current.cam);
            }, WHEEL_IDLE_MS);
        };

        const onKey = (e: KeyboardEvent) => {
            const action = zoomShortcut(e);
            if (!action || el.checkVisibility?.({ visibilityProperty: true }) === false) return;
            const active = document.activeElement;
            if (active?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') ||
                document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
            e.preventDefault();
            const from = current();
            const base = keyTarget ?? from;
            halt.current();
            onTake.current();
            const v = view();
            const target = action === "fit" ? fitCam(v)
                : zoomAt(base, v, base.scale * (action === "in" ? 1.25 : 0.8), v.w / 2, v.h / 2, false);
            keyTarget = target;
            const start = performance.now();
            const tick = (now: number) => {
                if (now - start >= SNAP_MS) {
                    keyTarget = null;
                    return commit(action === "fit" ? null : target);
                }
                const ease = (a: number, b: number) => snapScale(a, b, now - start);
                live.current.cam = { scale: ease(from.scale, target.scale), x: ease(from.x, target.x), y: ease(from.y, target.y) };
                anim = requestAnimationFrame(tick);
            };
            tick(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? start + SNAP_MS : start);
        };

        const pts = new Map<number, Pt>();
        let start: Pt;
        let pinch: { dist: number; scale: number } | null = null;
        let pinched = false;
        let samples: Sample[] = [];
        let anchor: Pt = { x: 0, y: 0 };
        const mid = () => {
            const [a, b] = [...pts.values()] as [Pt, Pt];
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
        };
        const startPinch = () => {
            pinch = pts.size === 2 ? { dist: Math.max(1, mid().dist), scale: current().scale } : null;
            if (pinch) {
                onTake.current();
                pinched = true;
                dragged.current = true;
            }
            samples = [];
        };

        const onDown = (e: PointerEvent) => {
            if (off(e)) return;
            if (e.pointerType === "mouse" && e.button !== 0) return;
            if (!pts.size) {
                start = local(e);
                pinched = false;
                // a touch that catches a glide stops it, and is not a click on what is under it
                dragged.current = stopAnim();
                keyTarget = null;
                if (dragged.current) live.current.cam ??= camRef.current.cam;
            }
            pts.set(e.pointerId, local(e));
            startPinch();
        };
        const onMove = (e: PointerEvent) => {
            const before = pts.get(e.pointerId);
            if (!before) return;
            const m0 = pts.size === 2 ? mid() : null;
            const now = local(e);
            pts.set(e.pointerId, now);
            if (pastDragThreshold(start, now, e.pointerType === "touch")) dragged.current = true;
            if (pinch && m0) {
                const m1 = mid();
                anchor = m1;
                const panned = panBy(current(), view(), m1.x - m0.x, m1.y - m0.y, false);
                live.current.cam = zoomAt(panned, view(), (pinch.scale * m1.dist) / pinch.dist, m1.x, m1.y, false);
            } else if (pts.size === 1 && dragged.current) {
                onTake.current();
                anchor = now;
                samples = addSample(samples, { t: performance.now(), x: now.x, y: now.y });
                live.current.cam = panBy(current(), view(), now.x - before.x, now.y - before.y, false);
            }
        };
        const onUp = (e: PointerEvent) => {
            if (!pts.delete(e.pointerId)) return;
            if (pts.size) return startPinch();
            // a plain click leaves a camera that is following someone alone
            if (live.current.cam && dragged.current) settle(pinched ? { x: 0, y: 0 } : velocityOf(samples, performance.now()), anchor);
        };

        window.addEventListener("keydown", onKey);
        for (const type of gestures) el.addEventListener(type, onGesture, { passive: false });
        el.addEventListener("wheel", onWheel, { passive: false });
        el.addEventListener("pointerdown", onDown);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return () => {
            stopAnim();
            clearTimeout(wheelIdle);
            cancelAnimationFrame(boundsFrame);
            window.removeEventListener("keydown", onKey);
            for (const type of gestures) el.removeEventListener(type, onGesture);
            el.removeEventListener("wheel", onWheel);
            el.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
        };
    }, [wrap, camRef, setCam, live, onTake]);
    return { dragged, halt };
}
