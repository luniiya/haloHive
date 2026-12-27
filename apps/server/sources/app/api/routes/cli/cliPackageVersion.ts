import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

export const CLI_VERSION_ROUTE = "/v1/cli/version";

/** What `hh update` compares against: the served package's sha256 (the CLI's version number never changes per build). */
export type CliPackageVersion = Readonly<{ sha256: string; size: number; builtAt: number }>;

let cache: { key: string; value: CliPackageVersion } | null = null;

/** Hashes the packed CLI once per file change (path + size + mtime); null when it isn't built. */
export async function readCliPackageVersion(packagePath: string | null): Promise<CliPackageVersion | null> {
    if (!packagePath) return null;
    const info = await stat(packagePath).catch(() => null);
    if (!info?.isFile()) return null;
    const key = `${packagePath}:${info.size}:${info.mtimeMs}`;
    if (cache?.key === key) return cache.value;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(packagePath)) hash.update(chunk as Buffer);
    const value = { sha256: hash.digest("hex"), size: info.size, builtAt: Math.round(info.mtimeMs) };
    cache = { key, value };
    return value;
}
