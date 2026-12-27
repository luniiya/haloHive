/** Bugs agents reported with the `report_bug` MCP tool, kept in the account's key-value store. */
export type BugItem = { key: string; value: string; version: number };
export type Bug = { key: string; version: number; title: string; description: string; directory: string | null; host: string | null; sessionId: string | null; createdAt: number; done: boolean; record: Record<string, unknown> };

export const BUG_KEY_PREFIX = "bug/";

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

const fromBase64 = (v: string) => new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0)));
const toBase64 = (v: string) => btoa(Array.from(new TextEncoder().encode(v), (b) => String.fromCharCode(b)).join(""));

/** Newest first; entries that cannot be read are skipped. */
export function parseBugs(items: readonly BugItem[]): Bug[] {
    return items
        .flatMap((item): Bug[] => {
            try {
                const record = JSON.parse(fromBase64(item.value)) as Record<string, unknown>;
                const title = text(record.title);
                if (!title) return [];
                return [{ key: item.key, version: item.version, title, description: text(record.description) ?? "", directory: text(record.directory), host: text(record.host), sessionId: text(record.sessionId), createdAt: typeof record.createdAt === "number" ? record.createdAt : 0, done: record.done === true, record }];
            } catch {
                return [];
            }
        })
        .sort((a, b) => b.createdAt - a.createdAt);
}

export const withDone = (bug: Bug, done: boolean) => ({ key: bug.key, version: bug.version, value: toBase64(JSON.stringify({ ...bug.record, done })) });
