// A Hive layout as a file: export the room (and its style) to JSON, import it back.

import { parseLayout } from "./editorModel";
import type { Layout } from "./officeModel";

const KIND = "halohive-hive";

export type LayoutFile = { layout: Layout; style: string | null };

/** The file's text: pretty JSON tagged so an import can tell it apart from any other JSON. */
export function layoutFileText(layout: Layout, style: string | null): string {
    return JSON.stringify({ kind: KIND, version: 1, style, layout }, null, 2) + "\n";
}

/** File name for an export, dated so a few backups can sit side by side. */
export const layoutFileName = (now: Date) => `hive-${now.toISOString().slice(0, 10)}.json`;

/** Reads an exported file back (a bare layout works too); null when it isn't a usable Hive layout. */
export function readLayoutFile(text: string): LayoutFile | null {
    let v: unknown;
    try {
        v = JSON.parse(text);
    } catch {
        return null;
    }
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    if (o.kind === KIND) {
        const layout = parseLayout(o.layout);
        return layout ? { layout, style: typeof o.style === "string" ? o.style : null } : null;
    }
    const layout = parseLayout(o);
    return layout ? { layout, style: null } : null;
}

/** Hands the user a JSON file. */
export function downloadJson(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
