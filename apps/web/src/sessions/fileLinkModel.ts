export const isFileLink = (href: string) => /^file:\/\//i.test(href);

export type FileLink = { path: string; relative: string | null; line?: number };

/** Only local, strict descendants get a viewer target. Keep other paths for copying. */
export function fileLink(href: string, root: string): FileLink | null {
    if (!isFileLink(href)) return null;
    let url: URL;
    let path: string;
    try {
        url = new URL(href);
        path = decodeURIComponent(url.pathname).replaceAll("\\", "/");
    } catch {
        return { path: href, relative: null };
    }
    const suffix = /:([1-9]\d*)$/.exec(url.pathname);
    if (suffix) path = path.slice(0, -suffix[0].length);
    const line = /^#L([1-9]\d*)(?:-L\d+)?$/i.exec(url.hash)?.[1] ?? suffix?.[1];
    if (url.host) return { path: `//${url.host}${path}`, relative: null };
    if (path.startsWith("//") || path.includes("\0")) return { path, relative: null };

    // Decoding can expose additional separators and dot segments after URL normalization.
    path = path.replace(/^\/([a-z]:\/)/i, "$1");
    const windows = /^[a-z]:\//i.test(path);
    const parts: string[] = [];
    for (const part of path.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") {
            if (parts.length > (windows ? 1 : 0)) parts.pop();
        } else parts.push(part);
    }
    path = (windows ? "" : "/") + parts.join("/");
    const base = root.replaceAll("\\", "/").replace(/\/+$/, "") + "/";
    const inside = windows ? path.toLowerCase().startsWith(base.toLowerCase()) : path.startsWith(base);
    const relative = root && inside ? path.slice(base.length) : "";
    return { path, relative: relative || null, line: line ? Number(line) : undefined };
}
