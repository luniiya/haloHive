/** Chat workspaces in the web app: which one a chat uses, and how its files are listed. Server rules live in the protocol package. */

import type { ChatWorkspace, ChatWorkspaceFile } from "@/api/chatWorkspaces";

export const DEFAULT_WORKSPACE = "default";

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/** The slug the server derives from a name (`Hair & Beauty` -> `hair-beauty`), or null when nothing usable is left. */
export function workspaceSlugFromName(name: string): string | null {
    const slug = name
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 32)
        .replace(/^-+|-+$/g, "");
    return SLUG_RE.test(slug) ? slug : null;
}

/** The workspace a new chat starts in: the last one used if it still exists, else the default one. */
export function pickWorkspace(list: readonly ChatWorkspace[], last: string | null | undefined): string {
    return list.find((w) => w.slug === last)?.slug ?? DEFAULT_WORKSPACE;
}

/** Instructions first (`AGENTS.md`, `CLAUDE.md`), then the memory index, then notes by path. */
export function orderWorkspaceFiles<T extends Pick<ChatWorkspaceFile, "path">>(files: readonly T[]): T[] {
    const rank = (p: string) => (p === "AGENTS.md" ? 0 : p === "CLAUDE.md" ? 1 : p === "memory/INDEX.md" ? 2 : 3);
    return [...files].sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
}

/** The `description:` of a note's frontmatter, if it has one. */
export function noteDescription(content: string): string | null {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
    const line = m?.[1]?.split(/\r?\n/).find((l) => l.startsWith("description:"));
    const text = line?.slice("description:".length).trim();
    return text ? text : null;
}
