import { useState } from "react";

import { t } from "@/i18n";

/** Copies `text` to the clipboard and says "Copied" for a moment. */
export function CopyButton({ text, label, small }: { text: string; label: string; small?: boolean }) {
    const [done, setDone] = useState(false);
    return (
        <button
            type="button"
            className={small ? "btn btn-small" : "btn"}
            onClick={() =>
                void navigator.clipboard?.writeText(text).then(() => {
                    setDone(true);
                    setTimeout(() => setDone(false), 1500);
                })
            }
        >
            {done ? t("copied") : label}
        </button>
    );
}
