import { useContext, useState } from "react";

import { t } from "@/i18n";
import { rpcProblem } from "@/sessions/rpcProblemModel";
import type { ToolImage } from "@/transcript/mediaModel";
import { IconRetry } from "./icons";
import { ImageGallery, ImageViewer } from "./ImageViewer";
import { SessionMediaLoader, useMedia } from "./mediaLoader";

function Thumb({ image, onOpen }: { image: ToolImage; onOpen: () => void }) {
    const [attempt, setAttempt] = useState(0);
    const state = useMedia(image, attempt);
    const ratio = image.width && image.height ? `${image.width} / ${image.height}` : undefined;
    // known size: as wide as 120px tall allows, but never wider than the column (it then shrinks, keeping its shape)
    const size = image.width && image.height ? { aspectRatio: ratio, width: `min(100%, ${Math.round((120 * image.width) / image.height)}px)` } : undefined;
    if (state && "failed" in state) {
        const problem = rpcProblem(state.failed);
        return (
            <button type="button" className="tool-thumb" data-state="failed" title={`${image.name} · ${t("retry")}`} onClick={() => setAttempt((n) => n + 1)}>
                <span>{t("imageUnavailable")}</span>
                {problem && <span className="tool-thumb-why">{t(problem)}</span>}
                <IconRetry size={14} />
            </button>
        );
    }
    const src = state?.src ?? null;
    return (
        <button
            type="button"
            className="tool-thumb"
            data-state={src ? "ready" : "loading"}
            style={size}
            title={image.name}
            aria-label={image.name}
            disabled={!src}
            onClick={() => src && onOpen()}
        >
            {src && <img src={src} alt={image.name} />}
        </button>
    );
}

/** The pictures tools showed the agent, as thumbnails; a click opens the viewer on the session's pictures. */
export function ToolImages({ images }: { images: readonly ToolImage[] }) {
    const load = useContext(SessionMediaLoader);
    const gallery = useContext(ImageGallery);
    // without a session gallery the viewer pages through this row only
    const [own, setOwn] = useState<number | null>(null);
    if (!load || !images.length) return null;
    return (
        <div className="tool-images" data-testid="tool-images">
            {images.map((image, i) => (
                <Thumb key={image.path} image={image} onOpen={() => (gallery ? gallery(image, images) : setOwn(i))} />
            ))}
            {own !== null && images[own] && <ImageViewer images={images} index={own} onIndex={setOwn} onClose={() => setOwn(null)} />}
        </div>
    );
}
