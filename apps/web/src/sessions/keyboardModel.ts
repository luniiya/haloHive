/** How much the viewport must shrink below its tallest height before we call it an on-screen keyboard. */
export const KEYBOARD_MIN_PX = 150;

/** Elements that bring up the on-screen keyboard when focused. */
export function isTextField(el: Element | null): boolean {
    if (!el) return false;
    if ((el as HTMLElement).isContentEditable) return true;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName !== "INPUT") return false;
    const type = ((el as HTMLInputElement).type || "text").toLowerCase();
    return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(type);
}

/**
 * The keyboard counts as open when a text field has focus and the visible height dropped well below the
 * tallest height seen at this width. Focus alone is not enough: Android's back key hides the keyboard but
 * keeps the focus. Without a height to compare (no visualViewport), focus decides.
 */
export function keyboardOpen(focused: boolean, height: number | null, tallest: number | null): boolean {
    if (!focused) return false;
    if (height === null || tallest === null) return true;
    return tallest - height >= KEYBOARD_MIN_PX;
}
