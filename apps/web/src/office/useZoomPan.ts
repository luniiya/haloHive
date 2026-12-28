import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";

import { addSample, MIN_SPEED, SNAP_MS, snapScale, speedOf, velocityOf, glideStep, type Sample, type Vel } from "./camMotionModel";
import { clampCam, maxScale, panBy, zoomAt, type Cam, type View } from "./cameraModel";
import { wheelSorter } from "@/ui/wheelModel";

import { pastDragThreshold } from "./officeHitModel";

/** Wheel distance per zoom step (trackpads send many small deltas). */
const WHEEL_STEP = 50;
/** A two-finger slide is handed to React this long after its last event. */
const PAN_IDLE_MS = 120;

type Pt = { x: number; y: number };

/**
 * The camera while a finger moves it (or a glide or pinch is settling): the room is moved straight from here every
 * frame, React only hears about the result once it is done. `null` when nothing is moving.
 */
export type LiveCam = { cam: Cam | null };

/**
 * Explore the office: wheel or pinch to zoom (around the pointer), drag or slide two fingers on a trackpad to pan, and a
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
        const local = (e: { clientX: number; clientY: number }): Pt => {
            const r = el.getBoundingClientRect();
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
        /** Hands a finished camera (whole scale) to React; until it renders, camRef already answers with it. */
        const commit = (c: Cam) => {
            const done = clampCam(c, view());
            camRef.current = { ...camRef.current, cam: done };
            live.current.cam = null;
            setCam(done);
        };
        /** After the last finger lifts: a pinch eases onto a whole scale, a flick glides on and slows down. */
        const settle = (vel: Vel, anchor: Pt) => {
            stopAnim();
            const start = current();
            const target = Math.max(1, Math.min(maxScale(view()), Math.round(start.scale)));
            const snapping = Math.abs(target - start.scale) > 1e-3;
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
        let wheel = 0;
        const sortWheel = wheelSorter();
        let panIdle = 0;
        halt.current = () => {
            stopAnim();
            clearTimeout(panIdle);
        };
        const onWheel = (e: WheelEvent) => {
            if (off(e)) return;
            e.preventDefault();
            const lines = e.deltaMode === 1 ? 33 : 1;
            if (sortWheel(e) === "pan") {
                // two fingers on a trackpad: the room follows them, like dragging it
                stopAnim();
                onTake.current();
                wheel = 0;
                live.current.cam = panBy(current(), view(), -e.deltaX * lines, -e.deltaY * lines, false);
                clearTimeout(panIdle);
                const at = local(e);
                panIdle = window.setTimeout(() => live.current.cam && (pts.size ? commit(live.current.cam) : settle({ x: 0, y: 0 }, at)), PAN_IDLE_MS);
                return;
            }
            wheel += e.deltaY * lines;
            if (Math.abs(wheel) < WHEEL_STEP) return;
            const dir = wheel < 0 ? 1 : -1;
            wheel = 0;
            stopAnim();
            onTake.current();
            const p = local(e);
            const c = current();
            commit(zoomAt(c, view(), Math.round(c.scale) + dir, p.x, p.y));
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

        el.addEventListener("wheel", onWheel, { passive: false });
        el.addEventListener("pointerdown", onDown);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        return () => {
            stopAnim();
            clearTimeout(panIdle);
            el.removeEventListener("wheel", onWheel);
            el.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
        };
    }, [wrap, camRef, setCam, live, onTake]);
    return { dragged, halt };
}
