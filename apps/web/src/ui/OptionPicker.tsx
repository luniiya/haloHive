import { useCallback, useRef, useState, type ReactNode } from "react";

import { ComposerPopover } from "./ComposerPopover";
import { IconCaret, IconCheck } from "./icons";

export type PickerOption = { value: string; label: string; description?: string };

/**
 * Reusable composer chip that opens a floating card grid instead of a native browser `<select>`.
 * Shares the `.model-picker` / `.model-card` styling with ModelPicker.
 */
export function OptionPicker({
    title,
    value,
    options,
    icon,
    disabled,
    testId,
    dataMode,
    onPick,
}: {
    title: string;
    value: string;
    options: readonly PickerOption[];
    icon?: ReactNode;
    disabled?: boolean;
    testId?: string;
    dataMode?: string;
    onPick: (value: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const wrap = useRef<HTMLDivElement>(null);
    const close = useCallback(() => setOpen(false), []);

    const current = options.find((o) => o.value === value);
    const hasDesc = options.some((o) => Boolean(o.description));

    return (
        <div className="model-picker-wrap" ref={wrap}>
            <button
                type="button"
                className="chip-select"
                data-testid={testId}
                data-mode={dataMode}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={title}
                title={current?.description ?? title}
                disabled={disabled}
                onClick={() => setOpen(!open)}
            >
                {icon}
                <span className="chip-text">{current?.label ?? value ?? title}</span>
                <IconCaret />
            </button>
            {open && (
                <ComposerPopover anchor={wrap} onClose={close}>
                    <div className="model-picker option-picker" role="dialog" aria-label={title} data-testid={testId ? `${testId}-picker` : undefined}>
                        <div className="model-picker-title">{title}</div>
                        <div className="model-grid">
                            {options.map((o) => {
                                const on = o.value === value;
                                return (
                                    <button
                                        type="button"
                                        key={o.value}
                                        className={`model-card${hasDesc ? "" : " option-card-compact"}`}
                                        aria-pressed={on}
                                        onClick={() => {
                                            setOpen(false);
                                            if (o.value !== value) onPick(o.value);
                                        }}
                                        data-testid={testId ? `${testId}-option-${o.value}` : undefined}
                                    >
                                        <span className="model-card-head">
                                            <span className="model-card-name">{o.label}</span>
                                            {on && <IconCheck size={15} className="model-card-check" />}
                                        </span>
                                        {o.description && <span className="model-card-desc">{o.description}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </ComposerPopover>
            )}
        </div>
    );
}
