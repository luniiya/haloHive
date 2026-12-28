import { describe, expect, it } from "vitest";

import { closeUp, closeUpScale, coverOf, focusOn, focusTarget, stepFocus, unfocus, type Focus, type Motion } from "./cameraFocusModel";
import { clampCam, fitCam, maxScale, panBy, type Cam, type View } from "./cameraModel";

const view: View = { w: 1200, h: 800, dpr: 1, artW: 400, artH: 260 };
const carded: View = { ...view, cover: { right: 370, bottom: 0 } };
const userCam: Cam = { scale: 4, x: -100, y: -50 };
/** Where a point of the room is on screen (CSS px). */
const onScreen = (c: Cam, v: View, p: { x: number; y: number }) => ({ x: c.x + (p.x * c.scale) / v.dpr, y: c.y + (p.y * c.scale) / v.dpr });

/** Runs the camera at 60 fps until it lands. */
function fly(from: Cam, target: Cam, v: View, motion: Motion | null = null) {
    const path = [from];
    let state = { cam: from, motion, scaled: false, landed: false };
    while (!state.landed && path.length < 600) path.push((state = stepFocus(state.cam, state.motion, target, v, 1 / 60)).cam);
    return { path, state };
}

describe("closeUpScale", () => {
    it("is two to three times the whole room, in whole device pixels", () => {
        for (const dpr of [1, 1.25, 2]) {
            const v = { ...view, dpr };
            const scale = closeUpScale(v, null);
            expect(Number.isInteger(scale)).toBe(true);
            expect(scale / fitCam(v).scale).toBeGreaterThanOrEqual(2);
            expect(scale / fitCam(v).scale).toBeLessThanOrEqual(3);
        }
    });
    it("never backs away from a deeper zoom, nor goes past the deepest (canvas memory on a big, dense screen)", () => {
        expect(closeUpScale({ ...view, dpr: 3 }, null)).toBe(maxScale({ ...view, dpr: 3 }));
        expect(closeUpScale(view, { ...userCam, scale: 11 })).toBe(11);
        expect(closeUpScale(view, { ...userCam, scale: 99 })).toBe(maxScale(view));
    });
});

describe("coverOf", () => {
    const box = { left: 100, top: 0, width: 1000, height: 700 };
    it("is the strip right of the free area beside a card", () => {
        expect(coverOf(box, { left: 730, top: 10, width: 360 })).toEqual({ right: 370, bottom: 0 });
    });
    it("is the strip below it for a phone's sheet, leaving some room whatever its height", () => {
        const phone = { left: 0, top: 0, width: 390, height: 800 };
        expect(coverOf(phone, { left: 0, top: 400, width: 390 })).toEqual({ right: 0, bottom: 400 });
        expect(coverOf(phone, { left: 0, top: 20, width: 390 })).toEqual({ right: 0, bottom: 560 });
    });
    it("is nothing without a card", () => {
        expect(coverOf(box, null)).toEqual({ right: 0, bottom: 0 });
    });
});

describe("closeUp", () => {
    it("puts the agent in the middle of what the card leaves free", () => {
        const at = { x: 200, y: 130 };
        expect(onScreen(closeUp(carded, at, null), carded, at)).toEqual({ x: (1200 - 370) / 2, y: 400 });
        const sheet = { ...view, cover: { right: 0, bottom: 300 } };
        expect(onScreen(closeUp(sheet, at, null), sheet, at)).toEqual({ x: 600, y: 250 });
    });
    it("does so by a wall too", () => {
        for (const at of [{ x: 395, y: 250 }, { x: 8, y: 30 }]) expect(onScreen(closeUp(carded, at, null), carded, at)).toEqual({ x: 415, y: 400 });
    });
    it("is a place the user can take over from without a jump", () => {
        const cam = closeUp(carded, { x: 395, y: 250 }, null);
        expect(panBy(cam, carded, 0, 0)).toEqual(cam);
    });
});

describe("focus", () => {
    const at = { x: 200, y: 130 };
    it("goes from agent to agent and still returns to the view from before the first", () => {
        const b = focusOn(focusOn(null, "a", userCam), "b", { scale: 9, x: 0, y: 0 });
        expect(b).toMatchObject({ agentId: "b", saved: userCam });
        expect(focusTarget(unfocus(b, fitCam(view)), view, null)).toEqual(clampCam(userCam, view));
    });
    it("keeps that view when a click catches the camera on its way back", () => {
        const back = unfocus(focusOn(null, "a", userCam), fitCam(view));
        expect(focusOn(back, "b", { scale: 9, x: 0, y: 0 }).saved).toEqual(userCam);
    });
    it("returns to the whole room when that is what was shown", () => {
        expect(focusTarget(unfocus(focusOn(null, "a", null), userCam), view, null)).toEqual(fitCam(view));
    });
    it("stays where the user moved it to, once they took over", () => {
        expect(focusTarget(unfocus(null, userCam), view, null)).toEqual(clampCam(userCam, view));
    });
    it("waits while nobody knows where the agent is", () => {
        const f: Focus = focusOn(null, "a", null);
        expect(focusTarget(f, view, null)).toBeNull();
        expect(focusTarget(f, view, at)).toEqual(closeUp(view, at, null));
    });
});

describe("stepFocus", () => {
    const target = closeUp(carded, { x: 60, y: 60 }, null);
    it("eases in without a jerk or an overshoot, and lands exactly on the target in about a second", () => {
        const { path, state } = fly(fitCam(carded), target, carded);
        expect(state).toMatchObject({ cam: target, landed: true, scaled: true });
        expect(path.length).toBeGreaterThan(30);
        expect(path.length).toBeLessThan(90);
        const scales = path.map((c) => c.scale);
        expect(scales).toEqual([...scales].sort((a, b) => a - b));
        const steps = scales.slice(1).map((s, i) => Math.log(s / scales[i]!));
        expect(steps[0]).toBeLessThan(Math.max(...steps));
    });
    it("lands in the same place at any frame rate", () => {
        const once = stepFocus(fitCam(view), null, target, view, 0.2);
        let twice = stepFocus(fitCam(view), null, target, view, 0.1);
        twice = stepFocus(twice.cam, twice.motion, target, view, 0.1);
        expect(twice.cam.scale).toBeCloseTo(once.cam.scale, 6);
        expect(twice.cam.x).toBeCloseTo(once.cam.x, 4);
    });
    it("follows a walking agent at the close-up's exact scale, never far behind", () => {
        let state = fly(fitCam(carded), closeUp(carded, { x: 150, y: 130 }, null), carded).state;
        for (let i = 1; i <= 60; i++) {
            const at = { x: 150 + (i / 60) * 48, y: 130 }; // three tiles a second
            state = stepFocus(state.cam, state.motion, closeUp(carded, at, null), carded, 1 / 60);
            expect(state.cam.scale).toBe(closeUpScale(carded, null));
            expect(Math.abs(onScreen(state.cam, carded, at).x - 415)).toBeLessThan(12 * state.cam.scale);
        }
    });
    it("is there at once with reduced motion", () => {
        expect(stepFocus(fitCam(view), null, target, view, 0.016, true)).toMatchObject({ cam: target, landed: true });
    });
});

it("eases back to the exact fractional wheel zoom after an agent close-up", () => {
    const saved = { ...userCam, scale: 4.137 };
    const focus = focusOn(null, "worker", saved);
    const near = fly(saved, focusTarget(focus, carded, { x: 180, y: 120 })!, carded).state.cam;
    const back = focusTarget(unfocus(focus, near), view, null)!;
    expect(fly(near, back, view).state.cam).toEqual(saved);
});
