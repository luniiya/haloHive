/** Phone bottom nav: where the back bubble leads from each page, and which pages carry the nav. */

/** The parent of a page, matching the back links in the desktop headers. */
export function backTarget(path: string): string {
    const parts = path.split("/").filter(Boolean);
    const [top, second, third] = parts;
    if (top === "direct") return "/new";
    // phones open Statistics from Settings
    if (top === "stats") return "/settings";
    if (top === "settings") {
        if (second === "agent" && third) return "/settings/agents";
        return parts.length > 1 ? "/settings" : "/";
    }
    if (top === "machines" && second) return "/machines";
    if (top === "automations" && second) {
        if (third === "edit") return `/automations/${second}`;
        return "/automations";
    }
    return "/";
}

/** Places in the nav sit at the root of the app: no back bubble there. Machines opens from a bubble at home, so it has one. */
export const ROOT_PAGES: readonly string[] = ["/", "/inbox", "/hive", "/settings", "/automations"];

export function isRootPage(path: string): boolean {
    return ROOT_PAGES.includes(path.replace(/\/+$/, "") || "/");
}

/** The session screen has its own bar (back, views, menu), so it gets no nav here. */
export function hasPageNav(path: string): boolean {
    return path !== "/" && !path.startsWith("/s/");
}
