// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { OptionPicker } from "./OptionPicker";
import { ScrollStrip } from "./ScrollStrip";

const pick = vi.fn();
let el: HTMLDivElement;
let root: Root;
beforeEach(() => {
    pick.mockReset();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    act(() =>
        root.render(
            <div className="composer">
                <ScrollStrip className="controls">
                    <OptionPicker title="Mode" value="a" options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} testId="chip" onPick={pick} />
                </ScrollStrip>
            </div>,
        ),
    );
});
afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
});

const get = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const press = (target: Element) => act(() => void target.dispatchEvent(new Event("pointerdown", { bubbles: true })));

it("marks the edges that hide more as it scrolls", () => {
    const strip = el.querySelector<HTMLElement>(".scroll-strip")!;
    Object.defineProperties(strip, { scrollWidth: { value: 340 }, clientWidth: { value: 240 } });
    const scrollTo = (x: number) => {
        strip.scrollLeft = x;
        act(() => void strip.dispatchEvent(new Event("scroll")));
        return ["data-more-start", "data-more-end"].map((a) => strip.hasAttribute(a));
    };
    expect(scrollTo(0)).toEqual([false, true]);
    expect(scrollTo(50)).toEqual([true, true]);
    expect(scrollTo(100)).toEqual([true, false]);
});

it("opens a picker outside the clipping strip, still in the composer, and picks from it", () => {
    act(() => get("chip")!.click());
    const panel = get("chip-picker")!;
    expect(panel.closest(".scroll-strip")).toBeNull();
    expect(panel.closest(".composer")).toBeTruthy();
    press(get("chip-option-b")!);
    act(() => get("chip-option-b")!.click());
    expect(pick).toHaveBeenCalledExactlyOnceWith("b");
    expect(get("chip-picker")).toBeNull();
});

it("closes the picker on a press elsewhere", () => {
    act(() => get("chip")!.click());
    press(document.body);
    expect(get("chip-picker")).toBeNull();
});
