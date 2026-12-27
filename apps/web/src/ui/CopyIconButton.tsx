import { useState } from "react";

import { t } from "@/i18n";
import { IconCheck, IconCopy } from "./icons";

/** A copy icon that turns into a check for a moment once `getText()` is on the clipboard. */
export function CopyIconButton({ getText, className }: { getText: () => string; className: string }) {
    const [done, setDone] = useState(false);
    const copy = () =>
        void navigator.clipboard?.writeText(getText()).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
        });
    const label = t(done ? "copied" : "copy");
    return (
        <button type="button" className={className} data-done={done} onClick={copy} aria-label={label} title={label}>
            {done ? <IconCheck size={16} /> : <IconCopy size={16} />}
        </button>
    );
}
