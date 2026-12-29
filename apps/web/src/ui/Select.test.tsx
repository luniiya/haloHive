// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Select, type SelectOption } from "./Select";

const OPTIONS: SelectOption[] = [
    { value: "claude", label: "Claude" },
    { value: "codex", label: "Codex", disabled: true },
    { value: "gemini", label: "Gemini", icon: <svg data-testid="gemini-icon" /> },
    { value: "kimi", label: "Kimi" },
];

let box: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(value: string) => void>>;

function Harness({ initial = "claude", disabled }: { initial?: string; disabled?: boolean }) {
    const [value, setValue] = useState(initial);
    return (
        <Select
            aria-label="Harness"
            value={value}
            options={OPTIONS}
            disabled={disabled}
            testId="harness"
            onChange={(v) => {
                onChange(v);
                setValue(v);
            }}
        />
    );
}

const trigger = () => document.querySelector<HTMLButtonElement>('[role="combobox"]')!;
const list = () => document.querySelector<HTMLElement>('[role="listbox"]');
const options = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
const activeLabel = () => document.getElementById(trigger().getAttribute("aria-activedescendant") ?? "")?.textContent;
const press = (key: string, target: HTMLElement = trigger()) =>
    act(async () => {
        target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
const render = (ui: React.ReactNode) => act(async () => root.render(ui));

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    onChange = vi.fn();
    box = document.createElement("div");
    document.body.append(box);
    root = createRoot(box);
});

afterEach(async () => {
    await act(async () => root.unmount());
    box.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it("shows the chosen option on a closed combobox", async () => {
    await render(<Harness initial="gemini" />);
    expect(trigger().getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(trigger().getAttribute("aria-label")).toBe("Harness");
    expect(trigger().textContent).toBe("Gemini");
    expect(trigger().querySelector('[data-testid="gemini-icon"]')).toBeTruthy();
    expect(list()).toBeNull();
});

it("opens a listbox on click and picks an option", async () => {
    await render(<Harness />);
    await act(async () => trigger().click());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(trigger().getAttribute("aria-controls")).toBe(list()!.id);
    expect(list()!.parentElement).toBe(document.body);
    expect(options().map((o) => o.textContent)).toEqual(["Claude", "Codex", "Gemini", "Kimi"]);
    expect(options().map((o) => o.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false"]);
    expect(options()[1]!.getAttribute("aria-disabled")).toBe("true");
    await act(async () => options()[3]!.click());
    expect(onChange).toHaveBeenCalledWith("kimi");
    expect(list()).toBeNull();
    expect(trigger().textContent).toBe("Kimi");
    expect(document.activeElement).toBe(trigger());
});

it("moves with the arrow keys over disabled options and picks with Enter", async () => {
    await render(<Harness />);
    await press("ArrowDown");
    expect(list()).toBeTruthy();
    expect(activeLabel()).toBe("Claude");
    await press("ArrowDown");
    expect(activeLabel()).toBe("Gemini");
    await press("ArrowDown");
    await press("ArrowDown");
    expect(activeLabel()).toBe("Kimi");
    await press("ArrowUp");
    expect(activeLabel()).toBe("Gemini");
    await press("Home");
    expect(activeLabel()).toBe("Claude");
    await press("End");
    expect(activeLabel()).toBe("Kimi");
    expect(options()[3]!.dataset.active).toBe("true");
    await press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("kimi");
    expect(list()).toBeNull();
});

it("opens with Enter or Space and jumps by typed letters", async () => {
    await render(<Harness />);
    await press(" ");
    expect(list()).toBeTruthy();
    let now = 1000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    await press("k");
    expect(activeLabel()).toBe("Kimi");
    await press("i");
    expect(activeLabel()).toBe("Kimi");
    await press("g");
    expect(activeLabel()).toBe("Kimi");
    now += 1000;
    await press("g");
    expect(activeLabel()).toBe("Gemini");
    await press("Enter");
    expect(onChange).toHaveBeenCalledWith("gemini");
    await press("Enter");
    expect(list()).toBeTruthy();
    expect(activeLabel()).toBe("Gemini");
});

it("closes on Escape without choosing, and keeps the Escape from an enclosing dialog", async () => {
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    await render(<Harness />);
    await act(async () => trigger().click());
    await press("ArrowDown");
    await press("Escape");
    document.removeEventListener("keydown", outer);
    expect(list()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(outer.mock.calls.filter(([e]) => (e as KeyboardEvent).key === "Escape")).toHaveLength(0);
});

it("closes on a press outside, but not on one inside the list", async () => {
    await render(<Harness />);
    await act(async () => trigger().click());
    await act(async () => {
        options()[0]!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(list()).toBeTruthy();
    await act(async () => {
        document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(list()).toBeNull();
});

it("ignores disabled options and a disabled trigger", async () => {
    await render(<Harness />);
    await act(async () => trigger().click());
    await act(async () => options()[1]!.click());
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).toBeTruthy();
    await act(async () => options()[0]!.click());
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).toBeNull();

    await render(<Harness disabled />);
    expect(trigger().disabled).toBe(true);
    await press("ArrowDown");
    expect(list()).toBeNull();
});

it("opens downward with room below, and upward near the bottom of the viewport", async () => {
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("innerWidth", 1000);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(200);
    let top = 100;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const rect = this.getAttribute("role") === "combobox" ? { top, bottom: top + 30, left: 40, width: 180, height: 30 } : { top: 0, bottom: 0, left: 0, width: 0, height: 0 };
        return { ...rect, right: rect.left + rect.width, x: rect.left, y: rect.top, toJSON: () => rect } as DOMRect;
    });
    await render(<Harness />);

    await act(async () => trigger().click());
    expect(list()!.dataset.placement).toBe("bottom");
    expect(list()!.style.top).toBe("136px");
    expect(list()!.style.left).toBe("40px");
    expect(list()!.style.minWidth).toBe("180px");
    await act(async () => trigger().click());

    top = 700;
    await act(async () => trigger().click());
    expect(list()!.dataset.placement).toBe("top");
    expect(list()!.style.top).toBe(`${700 - 6 - 200}px`);
});

it("draws the list inside an open modal dialog so it stays above the backdrop", async () => {
    await render(
        <dialog open>
            <Harness />
        </dialog>,
    );
    await act(async () => trigger().click());
    expect(list()!.parentElement).toBe(document.querySelector("dialog"));
});

it("in a dialog, the press that dismisses the list does not also click what is under it", async () => {
    vi.useFakeTimers();
    const backdrop = vi.fn();
    await render(
        <dialog open onClick={backdrop}>
            <Harness />
        </dialog>,
    );
    const dialog = document.querySelector("dialog")!;
    await act(async () => trigger().click());
    backdrop.mockClear();
    const tap = () => act(async () => {
        dialog.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        dialog.dispatchEvent(new Event("pointerup", { bubbles: true }));
        dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        vi.runAllTimers();
    });
    await tap();
    expect(list()).toBeNull();
    expect(backdrop).not.toHaveBeenCalled();
    await tap();
    expect(backdrop).toHaveBeenCalledOnce();
    vi.useRealTimers();
});

it("labels the trigger from a label element by id", async () => {
    await render(
        <>
            <label htmlFor="pick">Agent</label>
            <Select id="pick" value="claude" options={OPTIONS} onChange={onChange} />
        </>,
    );
    expect(trigger().id).toBe("pick");
    expect(trigger().labels[0]?.textContent).toBe("Agent");
    await act(async () => trigger().click());
    expect(list()!.getAttribute("aria-label")).toBe("Agent");
});
