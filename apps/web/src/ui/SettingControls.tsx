import { useEffect, useId, useState, type ReactNode } from "react";

type RowProps = { label: string; hint?: string; testId?: string };

function RowText({ id, label, hint }: { id: string; label: string; hint?: string }) {
    return (
        <div className="text">
            <div className="label" id={id}>
                {label}
            </div>
            {hint && <div className="desc">{hint}</div>}
        </div>
    );
}

export function SwitchSetting({ label, hint, testId, checked, disabled, onChange }: RowProps & { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
    const id = useId();
    return (
        <div className="setting">
            <RowText id={id} label={label} hint={hint} />
            <button type="button" className="toggle" role="switch" aria-checked={checked} aria-labelledby={id} disabled={disabled} onClick={() => onChange(!checked)} data-testid={testId} />
        </div>
    );
}

export function SelectSetting<T extends string>({
    label,
    hint,
    testId,
    value,
    options,
    disabled,
    onChange,
    children,
}: RowProps & { value: T; options: readonly { value: T; label: string }[]; disabled?: boolean; onChange: (next: T) => void; children?: ReactNode }) {
    const id = useId();
    const select = (
        <select className="input setting-select" aria-labelledby={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} data-testid={testId}>
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );
    if (!children) {
        return (
            <div className="setting">
                <RowText id={id} label={label} hint={hint} />
                {select}
            </div>
        );
    }
    return (
        <div className="setting setting-stack">
            <div className="setting-head">
                <RowText id={id} label={label} hint={hint} />
                {select}
            </div>
            {children}
        </div>
    );
}

/** A text field (a text area unless singleLine) that saves when it loses focus, only if the text changed. */
export function BlurSaveText({
    value,
    placeholder,
    label,
    maxLength,
    singleLine,
    disabled,
    testId,
    onSave,
}: { value: string; placeholder: string; label?: string; maxLength: number; singleLine?: boolean; disabled?: boolean; testId?: string; onSave: (text: string) => void }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    const props = {
        value: draft,
        maxLength,
        placeholder,
        disabled,
        "aria-label": label ?? placeholder,
        onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
        onBlur: () => draft.trim() !== value.trim() && onSave(draft),
        "data-testid": testId,
    };
    return singleLine ? <input className="input setting-select" {...props} /> : <textarea className="input textarea" rows={3} {...props} />;
}
