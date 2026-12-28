// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

import { AgentPanel } from "./AgentPanel";
import type { Bag } from "./inventoryModel";

vi.mock("./paint", () => ({ chibiSpriteMap: () => ({ img: { toDataURL: () => "data:," } }) }));

vi.mock("@/store/store", () => {
    const state = { sessions: {}, transcripts: {} };
    return { useStore: (select: (s: typeof state) => unknown) => select(state), openTranscript: vi.fn().mockResolvedValue(undefined) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => void delete (Element.prototype as Partial<Element>).scrollIntoView);

it("floats a busy agent's conversation with its accessory and inventory, and closes where scrolling returns a promise", () => {
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as Element["scrollIntoView"];
    const host = document.createElement("div");
    const root = createRoot(host);
    const [onToggleItem, onToggleAccessory, onRerollAccessory] = [vi.fn(), vi.fn(), vi.fn()];
    const onFire = vi.fn();
    const bag: Bag = { counts: { duck: 1 }, held: null, got: {}, at: 0 };
    act(() =>
        root.render(
            <MemoryRouter>
                <AgentPanel mythic onFire={onFire} agentId="claude-1" sessionId="s1" harness="claude" look="claude" mood="working" phone={false} bag={bag} accessory={{ id: "kawaii_bow", off: false }} stay={() => ({ kind: "active" })} onToggleItem={onToggleItem} onToggleAccessory={onToggleAccessory} onRerollAccessory={onRerollAccessory} onClose={vi.fn()} />
            </MemoryRouter>,
        ),
    );
    expect(host.querySelector('[data-testid="agent-panel"]')!.className).toContain("office-desk-panel");
    expect(host.querySelector('[data-testid="agent-stay"]')!.textContent).toBe("Staying while active");
    host.querySelector<HTMLButtonElement>('[data-testid="inventory-duck"]')!.click();
    expect(onToggleItem).toHaveBeenCalledWith("duck");
    const pill = host.querySelector<HTMLButtonElement>('[data-testid="agent-accessory"]')!;
    expect(pill.textContent).toBe("🎀Kawaii bow");
    expect(pill.getAttribute("aria-pressed")).toBe("true");
    pill.click();
    expect(onToggleAccessory).toHaveBeenCalledOnce();
    host.querySelector<HTMLButtonElement>('[data-testid="agent-accessory-reroll"]')!.click();
    expect(onRerollAccessory).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("✨ 1% MYTHIC");
    const fire = host.querySelector<HTMLButtonElement>('[data-testid="agent-fire"]')!;
    act(() => fire.click());
    expect(onFire).not.toHaveBeenCalled();
    act(() => host.querySelector<HTMLButtonElement>("dialog button")!.click());
    expect(host.querySelector("dialog")).toBeNull();
    expect(onFire).not.toHaveBeenCalled();
    act(() => fire.click());
    act(() => host.querySelector<HTMLButtonElement>("dialog .btn-danger")!.click());
    expect(onFire).toHaveBeenCalledOnce();
    expect(() => act(() => root.unmount())).not.toThrow();
});

it("updates the resting card through departure without a parent render", () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    const root = createRoot(host);
    const deadline = Date.now() + 2000;
    const label = () => host.querySelector('[data-testid="agent-stay"]')!.textContent;
    try {
        act(() => root.render(
            <MemoryRouter>
                <AgentPanel onFire={vi.fn()} agentId="codex-1" sessionId={null} harness="codex" look="codex" mood="resting" phone={false} accessory={null}
                    stay={() => ({ kind: "resting", ms: deadline - Date.now() })}
                    onToggleItem={vi.fn()} onToggleAccessory={vi.fn()} onRerollAccessory={vi.fn()} onClose={vi.fn()} />
            </MemoryRouter>,
        ));
        expect(label()).toBe("Leaves in 2s");
        act(() => { vi.advanceTimersByTime(1000); });
        expect(label()).toBe("Leaves in 1s");
        act(() => { vi.advanceTimersByTime(1000); });
        expect(label()).toBe("Leaving now…");
    } finally {
        act(() => root.unmount());
        vi.useRealTimers();
    }
});
