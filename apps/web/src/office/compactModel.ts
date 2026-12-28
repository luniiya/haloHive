/** Only live completion events count. Ignore prompts, progress and historical transcript loads. */
export function compacted(content: unknown): boolean {
    const outer = content as { t?: unknown; v?: { role?: unknown; content?: { type?: unknown; data?: { type?: unknown; phase?: unknown } } } } | null;
    const event = outer?.v?.content;
    return outer?.t === "plain" && outer.v?.role === "agent" && (event?.type === "event" || event?.type === "acp")
        && event.data?.type === "context-compaction" && (event.data.phase === "completed" || event.data.phase === "detected");
}

/** Feet stay planted through the squeeze, hold, overshoot and settle. */
export function compactAt(age: number) {
    if (age < 0 || age >= 1500) return null;
    const y = age < 250 ? 1 - 0.6 * (age / 250) ** 2
        : age < 1000 ? 0.4
        : age < 1150 ? 1.15 - 0.75 * ((1150 - age) / 150) ** 2
        : age < 1350 ? 1 + 0.15 * ((1350 - age) / 200) ** 2 : 1;
    return { y, x: 1 + (1 - y) * 0.3, label: age < 1000, burst: Math.max(0, (age - 1100) / 400) };
}
