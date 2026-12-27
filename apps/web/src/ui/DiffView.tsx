import { useMemo } from "react";

import { t } from "@/i18n";
import { KIND_LETTER, parseDiff, type ChangeRow } from "@/sessions/workspaceModel";

type FileRow = Pick<ChangeRow, "path" | "kind" | "added" | "removed" | "binary">;

/**
 * One changed file: kind letter, name, folder and +/- counts. `expanded` marks an inline diff opened
 * under it; `selected` marks the file shown in a side pane.
 */
export function ChangeItem({ row, expanded, selected, onClick }: { row: FileRow; expanded?: boolean; selected?: boolean; onClick: () => void }) {
    const slash = row.path.lastIndexOf("/");
    return (
        <button
            className="change-row"
            aria-expanded={expanded}
            aria-current={selected || undefined}
            onClick={onClick}
            data-testid={`change-${row.path}`}
        >
            <span className="kind" data-kind={row.kind}>
                {KIND_LETTER[row.kind]}
            </span>
            <span className="name">
                {row.path.slice(slash + 1)}
                {slash > 0 && <span className="dir">{row.path.slice(0, slash)}</span>}
            </span>
            {!row.binary && (row.added > 0 || row.removed > 0) && (
                <span className="stat">
                    <span className="add">+{row.added}</span> <span className="del">−{row.removed}</span>
                </span>
            )}
        </button>
    );
}

/** A unified diff with line numbers; `null` text while loading. */
export function DiffView({ text, error, binary }: { text: string | null; error: string | null; binary?: boolean }) {
    const rows = useMemo(() => (text ? parseDiff(text) : []), [text]);
    if (error) return <p className="panel-note error">{error}</p>;
    if (text === null) return <p className="panel-note">{t("loading")}</p>;
    if (!rows.some((r) => r.kind !== "meta")) return <p className="panel-note">{t(binary ? "binaryNoPreview" : "noDiff")}</p>;
    return (
        <pre className="code-view diff-view" data-testid="diff">
            {rows.map((r, i) =>
                r.kind === "meta" ? null : (
                    <div key={i} className="code-line" data-kind={r.kind}>
                        <span className="ln">{r.kind === "hunk" ? "" : (r.newNo ?? r.oldNo)}</span>
                        <span className="lc">{r.kind === "hunk" ? r.text : (r.kind === "add" ? "+" : r.kind === "del" ? "−" : " ") + (r.text || " ")}</span>
                    </div>
                ),
            )}
        </pre>
    );
}
