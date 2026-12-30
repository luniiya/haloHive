// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SelectSetting } from "./SettingControls";

let box: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    box = document.createElement("div");
    document.body.append(box);
    root = createRoot(box);
});

afterEach(async () => {
    await act(async () => root.unmount());
    box.remove();
    vi.unstubAllGlobals();
});

it("draws a setting's choices as the shared dropdown, named by the row's label", async () => {
    const onChange = vi.fn();
    const options = [
        { value: "low", label: "Low" },
        { value: "high", label: "High" },
    ] as const;
    await act(async () => root.render(<SelectSetting label="Effort" hint="How hard to think" value="low" options={options} onChange={onChange} testId="effort" />));
    const trigger = box.querySelector<HTMLButtonElement>('[data-testid="effort"]')!;
    expect(box.querySelector("select")).toBeNull();
    expect(trigger.getAttribute("role")).toBe("combobox");
    expect(document.getElementById(trigger.getAttribute("aria-labelledby")!)?.textContent).toBe("Effort");
    expect(trigger.textContent).toBe("Low");
    await act(async () => trigger.click());
    expect(document.querySelector('[role="listbox"]')!.getAttribute("aria-labelledby")).toBe(trigger.getAttribute("aria-labelledby"));
    await act(async () => document.querySelector<HTMLElement>('[data-testid="effort-option-high"]')!.click());
    expect(onChange).toHaveBeenCalledWith("high");
});
