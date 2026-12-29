import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { edit, type Draft } from "./vimKeys";
import { useDesktopVim } from "./useVim";

export function useVimComposer(field: RefObject<HTMLTextAreaElement | null>, update: (text: string, at: number) => void) {
    const enabled = useDesktopVim();
    const [normal, setNormal] = useState(false);
    const history = useRef<Draft[]>([]);
    const prefix = useRef("");
    const column = useRef<number | undefined>(undefined);
    const insertion = useRef<Draft | null>(null);
    const pending = useRef<number | null>(null);

    function reset() {
        setNormal(false);
        insertion.current = null;
        prefix.current = "";
        column.current = undefined;
    }
    function clear() {
        reset();
        history.current = [];
    }
    useLayoutEffect(() => {
        if (!enabled) clear();
    }, [enabled]);
    useLayoutEffect(() => {
        const at = pending.current;
        if (at !== null) field.current?.setSelectionRange(at, at);
        pending.current = null;
    });
    function remember(draft: Draft) {
        history.current.push(draft);
        if (history.current.length > 50) history.current.shift();
    }
    // A change command and everything typed until Escape or blur form one undo step.
    function finishInsert(value: string) {
        if (insertion.current && insertion.current.text !== value) remember(insertion.current);
        insertion.current = null;
    }
    function onBlur() {
        if (field.current) finishInsert(field.current.value);
        reset();
    }
    function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
        if (!enabled || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return false;
        const el = e.currentTarget;
        const draft = { text: el.value, at: el.selectionStart };
        if (!normal && e.key !== "Escape") {
            insertion.current ??= draft;
            return false;
        }
        if (e.key === "Enter" || e.key === "Tab") return false;
        if (e.key.length !== 1 && !["Escape", "Backspace", "Delete"].includes(e.key)) return false;
        e.preventDefault();
        if (e.key === "Escape" && normal) {
            el.blur();
            return true;
        }
        if (!normal) finishInsert(draft.text);
        const key = prefix.current + e.key;
        prefix.current = "";
        if (key === "g" || key === "d") {
            prefix.current = key;
            return true;
        }
        const undo = key === "u" ? history.current.pop() : undefined;
        const result = edit(undo ?? draft, key, column.current);
        column.current = result.column;
        if (result.insert) insertion.current = draft;
        else if (!undo && result.text !== draft.text) remember(draft);
        setNormal(!result.insert);
        if (draft.text !== result.text) {
            pending.current = result.at;
            update(result.text, result.at);
        } else {
            el.setSelectionRange(result.at, result.at);
        }
        return true;
    }
    return { enabled, normal: enabled && normal, onBlur, clear, onKeyDown };
}
