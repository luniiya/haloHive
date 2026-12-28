/** Files and git for a session's folder: path helpers, file decoding, diff parsing, status grouping. */

export type DirEntry = { name: string; type: "file" | "directory" | "other"; size?: number; modified?: number; gitIgnored?: boolean };

/** Folders first, then files, each by name (natural order, case-insensitive). */
export function sortEntries(entries: readonly DirEntry[]): DirEntry[] {
    const rank = (e: DirEntry) => (e.type === "directory" ? 0 : 1);
    return [...entries].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
}

export function joinPath(base: string, name: string): string {
    return base.endsWith("/") ? base + name : `${base}/${name}`;
}

/** The parent folder, or null when `path` is the session root (we never browse above it). */
export function parentPath(path: string, root: string): string | null {
    const p = path.replace(/\/+$/, "");
    const r = root.replace(/\/+$/, "");
    if (p === r || !p.startsWith(r + "/")) return null;
    return p.slice(0, p.lastIndexOf("/")) || "/";
}

/** Path segments below the root, each with its full path, for a breadcrumb. */
export function crumbs(path: string, root: string): { name: string; path: string }[] {
    const r = root.replace(/\/+$/, "");
    if (!path.startsWith(r)) return [];
    const rest = path.slice(r.length).split("/").filter(Boolean);
    return rest.map((name, i) => ({ name, path: `${r}/${rest.slice(0, i + 1).join("/")}` }));
}

const IMAGE: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", avif: "image/avif" };

export type FileView = { kind: "text"; text: string; lines: number } | { kind: "image"; src: string } | { kind: "binary"; bytes: number };

/** What to show for a file read as base64. Images by extension; anything with NUL bytes or invalid UTF-8 is binary. */
export function fileView(name: string, base64: string): FileView {
    const bin = atob(base64);
    const ext = name.toLowerCase().split(".").pop() ?? "";
    const mime = IMAGE[ext];
    if (mime) return { kind: "image", src: `data:${mime};base64,${base64}` };
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (bytes.subarray(0, 8000).includes(0)) return { kind: "binary", bytes: bytes.length };
    try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        return { kind: "text", text, lines: text ? text.split("\n").length : 0 };
    } catch {
        return { kind: "binary", bytes: bytes.length };
    }
}

export function formatBytes(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export type DiffLine = { kind: "add" | "del" | "ctx" | "hunk" | "meta"; text: string; oldNo: number | null; newNo: number | null };

/** Unified diff to rows with line numbers. File headers become `meta`. */
export function parseDiff(diff: string): DiffLine[] {
    const out: DiffLine[] = [];
    let oldNo = 0;
    let newNo = 0;
    let inHunk = false;
    for (const line of diff.replace(/\n$/, "").split("\n")) {
        const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        if (h) {
            oldNo = Number(h[1]);
            newNo = Number(h[2]);
            inHunk = true;
            out.push({ kind: "hunk", text: line, oldNo: null, newNo: null });
        } else if (!inHunk || line.startsWith("diff --git") || line.startsWith("\\")) {
            if (line.startsWith("diff --git")) inHunk = false;
            out.push({ kind: "meta", text: line, oldNo: null, newNo: null });
        } else if (line.startsWith("+")) out.push({ kind: "add", text: line.slice(1), oldNo: null, newNo: newNo++ });
        else if (line.startsWith("-")) out.push({ kind: "del", text: line.slice(1), oldNo: oldNo++, newNo: null });
        else out.push({ kind: "ctx", text: line.slice(1), oldNo: oldNo++, newNo: newNo++ });
    }
    return out;
}

export type ScmEntry = {
    path: string;
    previousPath: string | null;
    kind: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "conflicted";
    hasIncludedDelta: boolean;
    hasPendingDelta: boolean;
    stats: { includedAdded: number; includedRemoved: number; pendingAdded: number; pendingRemoved: number; isBinary: boolean };
};

export type ScmSnapshot = {
    repo: { isRepo: boolean; rootPath: string | null };
    branch: { head: string | null; upstream: string | null; ahead: number; behind: number; detached: boolean };
    capabilities?: { writeCommit?: boolean; writeInclude?: boolean; writeDiscard?: boolean };
    hasConflicts: boolean;
    entries: ScmEntry[];
};

export type ChangeRow = { path: string; previousPath: string | null; kind: ScmEntry["kind"]; added: number; removed: number; binary: boolean; staged: boolean };

/** One row per changed file, conflicts first, then by path. Line counts cover staged and unstaged changes. */
export function changeRows(snapshot: ScmSnapshot): ChangeRow[] {
    return snapshot.entries
        .map((e) => ({
            path: e.path,
            previousPath: e.previousPath,
            kind: e.kind,
            added: e.stats.includedAdded + e.stats.pendingAdded,
            removed: e.stats.includedRemoved + e.stats.pendingRemoved,
            binary: e.stats.isBinary,
            staged: e.hasIncludedDelta && !e.hasPendingDelta,
        }))
        .sort((a, b) => Number(b.kind === "conflicted") - Number(a.kind === "conflicted") || a.path.localeCompare(b.path));
}

export const KIND_LETTER: Record<ScmEntry["kind"], string> = { modified: "M", added: "A", deleted: "D", renamed: "R", copied: "C", untracked: "U", conflicted: "!" };

/** Commit request: every pending change, or just the picked paths. */
export function commitRequest(cwd: string, message: string, picked: readonly string[] | null) {
    return { cwd, message: message.trim(), scope: picked && picked.length ? { kind: "paths" as const, include: [...picked] } : { kind: "all-pending" as const } };
}

/** "main ↑2 ↓1" style summary parts for the branch line. */
export function branchLabel(b: ScmSnapshot["branch"]): string {
    return b.detached ? `${(b.head ?? "").slice(0, 7)} (detached)` : (b.head ?? "—");
}

/** Up to this much of the end of the session log is fetched (same as the old UI). */
export const LOG_TAIL_MAX_BYTES = 200_000;

/** A cut log tail starts mid-line: drop that partial first line. */
export function logTailText(tail: string, truncated: boolean): string {
    const text = tail.replace(/\s+$/, "");
    if (!truncated) return text;
    const nl = text.indexOf("\n");
    return nl < 0 ? text : text.slice(nl + 1);
}

export type CommitFile = {
    path: string;
    previousPath: string | null;
    kind: "modified" | "added" | "deleted" | "renamed";
    added: number;
    removed: number;
    binary: boolean;
    /** This file's part of the patch, from its `diff --git` line. */
    diff: string;
};

// Git quotes unusual paths using C escapes and octal UTF-8 bytes.
function unquote(path: string): string {
    if (!path.startsWith('"') || !path.endsWith('"')) return path;
    const escapes: Record<string, string> = { t: "\t", n: "\n", r: "\r", b: "\b", a: "\x07", v: "\v", f: "\f" };
    return path.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\./g, (part) => {
        if (part.length === 2) return escapes[part[1]!] ?? part[1]!;
        const bytes = part.split("\\").slice(1).map((octal) => parseInt(octal, 8));
        return new TextDecoder().decode(Uint8Array.from(bytes));
    });
}
const stripSide = (p: string) => unquote(p.replace(/\t$/, "")).replace(/^[ab]\//, "");

/** Splits `git show --format=fuller --patch` output into the commit message and one entry per changed file. */
export function splitCommitDiff(text: string): { message: string; files: CommitFile[] } {
    const lines = text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
    const first = lines.findIndex((l) => l.startsWith("diff --git "));
    const head = first < 0 ? lines : lines.slice(0, first);
    // the header lines, a blank line, then the message indented by four spaces
    const message = head
        .slice(head.indexOf("") + 1)
        .map((l) => (l.startsWith("    ") ? l.slice(4) : l))
        .join("\n")
        .trim();
    const files: CommitFile[] = [];
    if (first < 0) return { message, files };
    let cur: { lines: string[] } | null = null;
    const flush = () => {
        if (!cur) return;
        const ls = cur.lines;
        const git = /^diff --git ("?a\/.+?) ("?b\/.+)$/.exec(ls[0]!);
        let from = git ? stripSide(git[1]!) : "";
        let to = git ? stripSide(git[2]!) : "";
        let kind: CommitFile["kind"] = "modified";
        let binary = false;
        let added = 0;
        let removed = 0;
        let inHunk = false;
        for (const l of ls.slice(1)) {
            if (l.startsWith("@@")) inHunk = true;
            else if (inHunk && l.startsWith("+")) added++;
            else if (inHunk && l.startsWith("-")) removed++;
            else if (!inHunk) {
                if (l.startsWith("new file mode")) kind = "added";
                else if (l.startsWith("deleted file mode")) kind = "deleted";
                else if (l.startsWith("rename from ")) (kind = "renamed"), (from = unquote(l.slice(12)));
                else if (l.startsWith("rename to ")) to = unquote(l.slice(10));
                else if (l === "--- /dev/null") kind = "added";
                else if (l === "+++ /dev/null") kind = "deleted";
                else if (l.startsWith("--- ")) from = stripSide(l.slice(4));
                else if (l.startsWith("+++ ")) to = stripSide(l.slice(4));
                else if (l.startsWith("Binary files ") || l === "GIT binary patch") binary = true;
            }
        }
        const path = kind === "deleted" ? from : to || from;
        files.push({ path, previousPath: kind === "renamed" ? from : null, kind, added, removed, binary, diff: ls.join("\n") });
    };
    for (const l of lines.slice(first)) {
        if (l.startsWith("diff --git ")) {
            flush();
            cur = { lines: [l] };
        } else cur!.lines.push(l);
    }
    flush();
    return { message, files };
}

/** The message without its subject line and without trailers such as Co-Authored-By or Signed-off-by. */
export function commitBody(message: string): string {
    return message
        .split("\n")
        .slice(1)
        .filter((l) => !/^[a-z][\w-]*-by: .+$/i.test(l.trim()))
        .join("\n")
        .trim();
}
