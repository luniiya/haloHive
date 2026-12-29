import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

import { IconCaret, IconCheck } from "./icons";
import { edgeIndex, matchIndex, openIndex, placeList, stepIndex, type ListBox } from "./selectModel";
import { useDismiss } from "./useDismiss";

export type SelectOption<T extends string = string> = { value: T; label: string; icon?: ReactNode; disabled?: boolean };

/** Keys typed within this long of each other build one type-ahead query. */
const TYPEAHEAD_MS = 600;

/**
 * The app's dropdown, used instead of a native `<select>`: a button with `role="combobox"` opening a floating
 * `role="listbox"`. The list is a fixed popover in the top layer (inside the open dialog, if any, else on the body),
 * so no scrolling row or dialog clips it, and it opens upward when there is more room above, as in the composer.
 * `className` styles the trigger like the control it replaces (`input`, `choice`, ...).
 */
export function Select<T extends string>({
    value,
    options,
    onChange,
    disabled,
    placeholder,
    icon,
    className,
    id,
    title,
    testId,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledby,
}: {
    value: T;
    options: readonly SelectOption<T>[];
    onChange: (value: T) => void;
    disabled?: boolean;
    placeholder?: string;
    /** shown before the chosen label; defaults to the chosen option's own icon */
    icon?: ReactNode;
    className?: string;
    id?: string;
    title?: string;
    testId?: string;
    "aria-label"?: string;
    "aria-labelledby"?: string;
}) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const wrap = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const typed = useRef({ query: "", at: 0 });
    const listId = useId();
    const optionId = (i: number) => `${listId}-${i}`;

    const current = options.find((o) => o.value === value);
    const close = useCallback(() => setOpen(false), []);
    useDismiss(wrap, open, close, list);

    useEffect(() => {
        if (disabled) setOpen(false);
    }, [disabled]);

    const show = () => {
        setActive(openIndex(options, value));
        typed.current.query = "";
        setOpen(true);
    };

    const pick = (i: number) => {
        const o = options[i];
        if (!o || o.disabled) return;
        setOpen(false);
        wrap.current?.focus();
        if (o.value !== value) onChange(o.value);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
        const key = e.key;
        if (disabled) return;
        if (!open) {
            if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
                e.preventDefault();
                show();
            }
            return;
        }
        const now = Date.now();
        const typing = key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
        if (typing && (key !== " " || (typed.current.query && now - typed.current.at < TYPEAHEAD_MS))) {
            e.preventDefault();
            const query = (now - typed.current.at < TYPEAHEAD_MS ? typed.current.query : "") + key;
            typed.current = { query, at: now };
            setActive((i) => matchIndex(options, i, query));
            return;
        }
        const move: Record<string, () => number> = {
            ArrowDown: () => stepIndex(options, active, 1),
            ArrowUp: () => stepIndex(options, active, -1),
            Home: () => edgeIndex(options),
            End: () => edgeIndex(options, true),
        };
        if (move[key]) {
            e.preventDefault();
            setActive(move[key]());
        } else if (key === "Enter" || key === " ") {
            e.preventDefault();
            pick(active);
        } else if (key === "Escape") {
            // keep an enclosing dialog open: only the list closes
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
        } else if (key === "Tab") {
            setOpen(false);
        }
    };

    const lead = icon ?? current?.icon;
    return (
        <>
            <button
                ref={wrap}
                type="button"
                id={id}
                role="combobox"
                className={className ? `select-trigger ${className}` : "select-trigger"}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledby}
                title={title}
                disabled={disabled}
                data-value={value}
                data-testid={testId}
                onClick={() => (open ? setOpen(false) : show())}
                onKeyDown={onKeyDown}
            >
                {lead && <span className="select-icon">{lead}</span>}
                <span className={current ? "select-text" : "select-text select-placeholder"}>{current?.label ?? placeholder ?? value}</span>
                <IconCaret className="select-caret" />
            </button>
            {open && (
                <SelectList
                    anchor={wrap}
                    listRef={list}
                    id={listId}
                    label={ariaLabel}
                    labelledby={ariaLabelledby}
                    active={active}
                    testId={testId}
                >
                    {options.map((o, i) => {
                        const on = o.value === value;
                        return (
                            <li
                                key={o.value}
                                id={optionId(i)}
                                role="option"
                                className="select-option"
                                aria-selected={on}
                                aria-disabled={o.disabled || undefined}
                                data-active={i === active || undefined}
                                data-value={o.value}
                                data-testid={testId ? `${testId}-option-${o.value}` : undefined}
                                onPointerMove={() => !o.disabled && i !== active && setActive(i)}
                                onClick={() => pick(i)}
                            >
                                {o.icon && <span className="select-icon">{o.icon}</span>}
                                <span className="select-text">{o.label}</span>
                                <IconCheck size={15} className="select-check" />
                            </li>
                        );
                    })}
                </SelectList>
            )}
        </>
    );
}

/** The open list: measured, then placed under or over its trigger, and kept there while the page scrolls or resizes. */
function SelectList({
    anchor,
    listRef,
    id,
    label,
    labelledby,
    active,
    testId,
    children,
}: {
    anchor: RefObject<HTMLElement | null>;
    listRef: RefObject<HTMLUListElement | null>;
    id: string;
    label?: string;
    labelledby?: string;
    active: number;
    testId?: string;
    children: ReactNode;
}) {
    const [host] = useState(() => anchor.current?.closest<HTMLElement>("dialog[open]") ?? document.body);
    // a trigger named by a <label> passes that name on to its list
    const [named] = useState(() => label ?? (labelledby ? undefined : (anchor.current as HTMLButtonElement | null)?.labels?.[0]?.textContent?.trim() || undefined));
    const [box, setBox] = useState<ListBox | null>(null);
    const applied = useRef({ top: 0, left: 0 });

    const place = useCallback(() => {
        const el = listRef.current;
        const from = anchor.current;
        if (!el || !from) return;
        // a transformed ancestor (an opening dialog) moves fixed boxes: measure where 0,0 really is and allow for it
        const at = el.getBoundingClientRect();
        const origin = { x: at.left - applied.current.left, y: at.top - applied.current.top };
        const size = { width: at.width, height: el.scrollHeight + (el.offsetHeight - el.clientHeight) };
        const next = placeList(from.getBoundingClientRect(), size, { width: window.innerWidth, height: window.innerHeight });
        const moved = { ...next, top: next.top - origin.y, left: next.left - origin.x };
        applied.current = { top: moved.top, left: moved.left };
        setBox(moved);
    }, [anchor, listRef]);

    useLayoutEffect(() => {
        // the top layer keeps the list above a modal dialog and out of its scrolling box; older browsers fall back
        // to the fixed position alone
        const el = listRef.current;
        if (el?.showPopover && !el.matches(":popover-open")) el.showPopover();
        place();
    }, [place, listRef]);

    useEffect(() => {
        const onScroll = (e: Event) => {
            if (!listRef.current?.contains(e.target as Node)) place();
        };
        window.addEventListener("resize", place);
        window.addEventListener("scroll", onScroll, true);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", onScroll, true);
        };
    }, [place, listRef]);

    useEffect(() => {
        if (host === document.body) return;
        // as with a native select, the press that dismisses the list does nothing else: in a dialog it would
        // otherwise land on the backdrop and close the form
        const swallow = (e: MouseEvent) => {
            e.stopPropagation();
            e.preventDefault();
        };
        const disarm = () => setTimeout(() => document.removeEventListener("click", swallow, true));
        const away = (e: PointerEvent) => {
            const at = e.target as Node;
            if (listRef.current?.contains(at) || anchor.current?.contains(at)) return;
            document.addEventListener("click", swallow, true);
            document.addEventListener("pointerup", disarm, { capture: true, once: true });
        };
        document.addEventListener("pointerdown", away, true);
        return () => document.removeEventListener("pointerdown", away, true);
    }, [host, anchor, listRef]);

    useEffect(() => {
        if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView?.({ block: "nearest" });
    }, [active, id]);

    const style: CSSProperties = box
        ? { top: box.top, left: box.left, minWidth: box.minWidth, maxHeight: box.maxHeight }
        : { top: 0, left: 0, visibility: "hidden" };
    return createPortal(
        <ul
            ref={listRef}
            id={id}
            role="listbox"
            popover="manual"
            className="select-list"
            aria-label={named}
            aria-labelledby={labelledby}
            data-placement={box?.placement}
            data-testid={testId ? `${testId}-list` : undefined}
            style={style}
            // keep focus on the trigger, and keep clicks from reaching whatever holds it in the React tree
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
        >
            {children}
        </ul>,
        host,
    );
}
