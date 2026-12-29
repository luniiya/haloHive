import { useCallback, useRef, useState } from "react";

import { t } from "@/i18n";
import { ComposerPopover } from "./ComposerPopover";
import { IconCamera, IconFile, IconImage, IconPlus } from "./icons";

/**
 * The composer's + button: a small menu with Photos (an `image/*` picker, which Android answers
 * with its gallery/camera chooser) and Files (the plain file picker).
 */
export function AttachMenu({ onFiles, onCamera }: { onCamera?: () => void; onFiles: (files: FileList | null) => void }) {
    const [open, setOpen] = useState(false);
    const wrap = useRef<HTMLDivElement>(null);
    const photos = useRef<HTMLInputElement>(null);
    const files = useRef<HTMLInputElement>(null);
    const dismiss = useCallback(() => setOpen(false), []);

    const pick = (input: HTMLInputElement | null) => {
        setOpen(false);
        input?.click();
    };
    const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        onFiles(e.target.files);
        e.target.value = "";
    };

    return (
        <div className="menu-wrap" ref={wrap}>
            <button
                type="button"
                className="icon-btn attach"
                data-testid="attach"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={t("attachFiles")}
                title={t("attachFiles")}
                onClick={() => setOpen(!open)}
            >
                <IconPlus />
            </button>
            {open && (
                <ComposerPopover anchor={wrap} onClose={dismiss}>
                    <div className="menu menu-up" role="menu">
                        {onCamera && <button type="button" role="menuitem" className="menu-item menu-item-icon" onClick={() => {
                            dismiss();
                            onCamera();
                        }}>
                            <IconCamera size={16} />
                            {t("liveCamera")}
                        </button>}
                        <button type="button" role="menuitem" className="menu-item menu-item-icon" data-testid="attach-photos" onClick={() => pick(photos.current)}>
                            <IconImage size={16} />
                            {t("attachPhotos")}
                        </button>
                        <button type="button" role="menuitem" className="menu-item menu-item-icon" data-testid="attach-files" onClick={() => pick(files.current)}>
                            <IconFile size={16} />
                            {t("attachFilesItem")}
                        </button>
                    </div>
                </ComposerPopover>
            )}
            <input ref={photos} type="file" accept="image/*" multiple hidden data-testid="attach-photos-input" onChange={onChange} />
            <input ref={files} type="file" multiple hidden data-testid="attach-input" onChange={onChange} />
        </div>
    );
}
