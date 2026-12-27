import type { FormEvent } from "react";

import { t } from "@/i18n";
import { IconClose, IconSearch } from "./icons";

/**
 * The one search field: a rounded pill with a clear button. `bottom` floats it above the phone bar,
 * the phone convention for search; on desktop it stays where it is in the page.
 */
export function SearchField({
    value,
    onChange,
    placeholder,
    testId,
    className = "",
    bottom = false,
    onSubmit,
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    testId?: string;
    className?: string;
    bottom?: boolean;
    onSubmit?: () => void;
}) {
    const cls = `search-field ${bottom ? "search-bottom " : ""}${className}`.trim();
    const body = (
        <>
            <IconSearch size={16} />
            <input
                type="search"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && onChange("")}
                placeholder={placeholder}
                aria-label={placeholder}
                enterKeyHint="search"
                data-testid={testId}
            />
            {value && (
                <button type="button" className="search-clear" aria-label={t("clearSearch")} title={t("clearSearch")} onClick={() => onChange("")} data-testid={testId && `${testId}-clear`}>
                    <IconClose size={12} />
                </button>
            )}
        </>
    );
    if (onSubmit)
        return (
            <form
                className={cls}
                onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    onSubmit();
                }}
            >
                {body}
            </form>
        );
    return <label className={cls}>{body}</label>;
}
