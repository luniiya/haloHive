import { useEffect, useRef, type ReactNode, type KeyboardEventHandler } from "react";

import { t } from "@/i18n";
import { IconClose } from "./icons";

/**
 * A modal built on the native <dialog>: focus trap, Escape and backdrop click close it.
 * `closeButton` adds an × next to the title; `className` sizes bigger dialogs.
 */
export function Dialog({
    title,
    onClose,
    children,
    testId,
    className,
    closeButton,
    onKeyDown,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
    testId?: string;
    className?: string;
    closeButton?: boolean;
    onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
}) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (el && !el.open) el.showModal?.();
        return () => el?.close?.();
    }, []);

    return (
        <dialog
            ref={ref}
            onKeyDown={onKeyDown}
            className={className ? `dialog ${className}` : "dialog"}
            data-testid={testId}
            aria-label={title}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="dialog-body">
                {closeButton ? (
                    <div className="dialog-head">
                        <h2 className="dialog-title">{title}</h2>
                        <button className="icon-btn icon-btn-small" onClick={onClose} aria-label={t("close")} title={t("close")} data-testid="dialog-close">
                            <IconClose size={16} />
                        </button>
                    </div>
                ) : (
                    <h2 className="dialog-title">{title}</h2>
                )}
                {children}
            </div>
        </dialog>
    );
}
