import { expect, it } from "vitest";
import { compactAt, compacted } from "./compactModel";

it("squeezes, holds, overshoots, sparkles and settles", () => {
    expect(compactAt(-1)).toBeNull();
    expect(compactAt(0)).toMatchObject({ x: 1, y: 1 });
    expect(compactAt(150)!.y).toBeGreaterThan(0.4);
    expect(compactAt(250)).toEqual(compactAt(999));
    expect(compactAt(800)).toMatchObject({ y: 0.4, x: 1.18, label: true });
    expect(compactAt(1150)!.y).toBeGreaterThan(1);
    expect(compactAt(1200)!.burst).toBeGreaterThan(0);
    expect(compactAt(1400)).toMatchObject({ y: 1, x: 1, label: false });
    expect(compactAt(1500)).toBeNull();
});

it("recognizes compaction boundaries in live agent events only", () => {
    const event = (type: string, phase: string, role = "agent") => ({ t: "plain", v: { role, content: { type, data: { type: "context-compaction", phase } } } });
    expect(compacted(event("event", "completed"))).toBe(true);
    expect(compacted(event("acp", "detected"))).toBe(true);
    expect(compacted(event("event", "progress"))).toBe(false);
    expect(compacted(event("event", "completed", "user"))).toBe(false);
    expect(compacted(null)).toBe(false);
});
