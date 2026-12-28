// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { fitCam, type Cam } from "./cameraModel";
import { officeFrame } from "./framePace";
import { useZoomPan, type LiveCam } from "./useZoomPan";

const view = { w: 800, h: 600, dpr: 1, artW: 400, artH: 200 };
const initial = { scale: 4, x: -300, y: -100 };
const camera = { current: { cam: initial, view } };
const live = { current: { cam: null } as LiveCam };
const take = { current: vi.fn() };
const save = vi.fn();
let el: HTMLDivElement;
let unmount: () => void;

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();
    vi.clearAllMocks();
    camera.current.cam = initial;
    live.current.cam = null;
    el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    function OfficeCamera() {
        useZoomPan({ current: el }, camera, save, live, take);
        return null;
    }
    act(() => root.render(<OfficeCamera />));
    unmount = () => act(() => root.unmount());
});
afterEach(() => {
    unmount();
    el.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const key = (key: string, code = "", metaKey = false) =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key, code, ctrlKey: !metaKey, metaKey, cancelable: true }));

function expectAnchor(c: Cam, x: number, y: number) {
    expect((x - c.x) / c.scale).toBeCloseTo((x - initial.x) / initial.scale);
    expect((y - c.y) / c.scale).toBeCloseTo((y - initial.y) / initial.scale);
}

it.each([true, false])("cancels fractional wheel events and retains pointer zoom after idle (ctrl %s)", (ctrlKey) => {
    const event = new WheelEvent("wheel", { ctrlKey, deltaY: -0.5, clientX: 180, clientY: 210, cancelable: true });
    el.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(take.current).toHaveBeenCalledOnce();
    const c = live.current.cam!;
    expect(c.scale).toBeGreaterThan(4);
    expect(c.scale).toBeLessThan(4.05);
    expectAnchor(c, 180, 210);
    vi.runAllTimers();
    expect(camera.current.cam).toEqual(c);
});

it.each([
    ["+", "", 5], ["=", "", 5], ["-", "", 3.2], ["_", "", 3.2],
    ["", "NumpadAdd", 5], ["", "NumpadSubtract", 3.2], ["0", "", 2], ["", "Numpad0", 2],
] as const)("handles Ctrl and Cmd with %s %s", (value, code, scale) => {
    for (const meta of [false, true]) {
        camera.current.cam = initial;
        expect(key(value, code, meta)).toBe(false);
        expect(take.current).toHaveBeenCalled();
        vi.runAllTimers();
        const c = camera.current.cam;
        expect(c.scale).toBe(scale);
        if (scale === 2) {
            expect(c).toEqual(fitCam(view));
            expect(save).toHaveBeenLastCalledWith(null);
        } else expectAnchor(c, 400, 300);
    }
});

it.each(["input", "textarea", "select", "div"])("leaves shortcuts alone while editing a %s", (tag) => {
    const field = document.createElement(tag);
    if (tag === "div") field.setAttribute("contenteditable", "true");
    field.tabIndex = 0;
    el.append(field);
    field.focus();
    expect(key("+")).toBe(true);
    expect(key("-", "", true)).toBe(true);
    expect(key("0")).toBe(true);
    expect(take.current).not.toHaveBeenCalled();
});

it("leaves shortcuts to an open dialog", () => {
    const dialog = document.createElement("dialog");
    dialog.open = true;
    el.append(dialog);
    expect(key("+")).toBe(true);
    expect(take.current).not.toHaveBeenCalled();
});

it("uses cumulative WebKit pinch scales and cancels native zoom", () => {
    for (const [type, scale] of [["gesturestart", 1], ["gesturechange", 1.1], ["gesturechange", 1.2], ["gestureend", 1.2]] as const) {
        const event = new MouseEvent(type, { clientX: 180, clientY: 210, cancelable: true });
        expect(el.dispatchEvent(Object.assign(event, { scale }))).toBe(false);
    }
    expect(camera.current.cam.scale).toBeCloseTo(4.8);
    expectAnchor(camera.current.cam, 180, 210);
});

it("keeps a sideways slide panning until a pinch takes over", () => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaX: 8, deltaY: 1 }));
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: 2 }));
    expect(live.current.cam).toEqual({ scale: 4, x: -308, y: -103 });
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, metaKey: true }));
    expect(live.current.cam!.scale).toBeGreaterThan(4);
});

it("accumulates quick shortcuts and lets a wheel interrupt the animation", () => {
    key("+");
    key("+");
    vi.runAllTimers();
    expect(camera.current.cam.scale).toBe(6.25);
    key("0");
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
    vi.runAllTimers();
    expect(camera.current.cam.scale).toBeGreaterThan(6.25);
});

it.each([false, true])("shares one snapshot and one camera commit over 60 fractional ticks (pinch %s)", (ctrlKey) => {
    const bounds = vi.spyOn(el, "getBoundingClientRect");
    let drawn = 0;
    let frozen = false;
    for (let i = 1; i <= 60; i++) {
        el.dispatchEvent(new WheelEvent("wheel", { ctrlKey, deltaY: ctrlKey ? -0.1 : -0.5, clientX: 180, clientY: 210 }));
        const c = live.current.cam!;
        expectAnchor(c, 180, 210);
        const zooming = c.scale !== camera.current.cam.scale;
        const paint = officeFrame(i * 16, drawn, true, frozen, zooming);
        expect(paint).toBe(i === 1 ? "scene" : "transform");
        if (paint === "scene") drawn = i * 16;
        frozen = zooming;
    }
    expect(bounds).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(save).toHaveBeenCalledOnce();
    expect(camera.current.cam.scale).toBeCloseTo(4 * Math.exp(0.06));
    expect(Math.round(camera.current.cam.scale)).toBe(initial.scale);
    expect(officeFrame(drawn + 1, drawn, false, frozen, false)).toBe("scene");
});
