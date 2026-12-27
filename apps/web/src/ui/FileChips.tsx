import { useContext, useState } from "react";
import { SessionMediaLoader, useMedia } from "./mediaLoader";
import { t } from "@/i18n";
import { formatBytes, type AudioAttachment, type FileChip } from "@/sessions/attachmentsModel";
import { IconClose, IconFile } from "./icons";

function AudioPlayer({ audio }: { audio: AudioAttachment }) {
    const [attempt, setAttempt] = useState(0);
    const [broken, setBroken] = useState(false);
    const media = useMedia(audio, attempt);
    if (broken || (media && "failed" in media)) {
        return <button type="button" className="btn" onClick={() => {
            setBroken(false);
            setAttempt(n => n + 1);
        }}>{audio.name} · {t("retry")}</button>;
    }
    return <audio controls preload="metadata" aria-label={audio.name} src={media?.src} onError={() => setBroken(true)} />;
}

/** Files on a message or in the composer; `onRemove` adds a remove button to each. */
export function FileChips({ files, onRemove }: { files: readonly FileChip[]; onRemove?: (index: number) => void }) {
    const load = useContext(SessionMediaLoader);
    return (
        <ul className="file-chips" data-testid="file-chips">
            {files.map((f, i) => f.audio && load && !onRemove ? (
                <li key={f.audio.path}><AudioPlayer audio={f.audio} /></li>
            ) : (
                <li key={`${f.name}-${i}`} className="file-chip">
                    <IconFile size={14} />
                    <span className="file-chip-name">{f.name}</span>
                    <span className="file-chip-size">{formatBytes(f.sizeBytes)}</span>
                    {onRemove && (
                        <button type="button" className="file-chip-remove" aria-label={t("removeFile").replace("{name}", f.name)} onClick={() => onRemove(i)}>
                            <IconClose size={12} />
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}
