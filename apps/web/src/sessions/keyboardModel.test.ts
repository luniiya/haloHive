import { describe, expect, it } from "vitest";

import { isTextField, keyboardOpen } from "./keyboardModel";

const el = (tag: string, type?: string) => ({ tagName: tag, type, isContentEditable: false }) as unknown as Element;

describe("isTextField", () => {
    it("takes textareas and text-like inputs", () => {
        expect(isTextField(el("TEXTAREA"))).toBe(true);
        expect(isTextField(el("INPUT", "text"))).toBe(true);
        expect(isTextField(el("INPUT", "search"))).toBe(true);
        expect(isTextField(el("INPUT"))).toBe(true);
    });
    it("skips buttons, checkboxes and nothing", () => {
        expect(isTextField(el("BUTTON"))).toBe(false);
        expect(isTextField(el("INPUT", "checkbox"))).toBe(false);
        expect(isTextField(null)).toBe(false);
    });
    it("takes contenteditable", () => {
        expect(isTextField({ tagName: "DIV", isContentEditable: true } as unknown as Element)).toBe(true);
    });
});

describe("keyboardOpen", () => {
    it("needs focus", () => expect(keyboardOpen(false, 400, 900)).toBe(false));
    it("needs the viewport to shrink", () => {
        expect(keyboardOpen(true, 400, 900)).toBe(true);
        expect(keyboardOpen(true, 880, 900)).toBe(false);
    });
    it("falls back to focus without a viewport height", () => expect(keyboardOpen(true, null, null)).toBe(true));
});
