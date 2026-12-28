export const PIXEL_FONT = '"Pixelify Sans", ui-monospace, monospace';
export const BUBBLE_FONT_WEIGHT = 700;

export function bubbleFont(size: number, family = PIXEL_FONT): string {
    return `${BUBBLE_FONT_WEIGHT} ${Math.round(size)}px ${family}`;
}

export function bubbleLabel(text: string, textCase: string): string {
    return textCase === "uppercase" ? text.toUpperCase() : text;
}

export type BubbleTextContext = { font: string; measureText(text: string): { width: number } };

export function measureBubbleText(g: BubbleTextContext, text: string, size: number, family = PIXEL_FONT): number {
    g.font = bubbleFont(size, family);
    return g.measureText(text).width;
}

export function loadBubbleFont(size: number, family = PIXEL_FONT): Promise<unknown> | null {
    if (typeof document === "undefined" || !("fonts" in document)) return null;
    return document.fonts.load(bubbleFont(size, family)).catch(() => undefined);
}
