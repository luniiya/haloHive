import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readCliPackageVersion } from "./cliPackageVersion";

describe("readCliPackageVersion", () => {
    it("returns the sha256 and size of the packed CLI, and follows changes", async () => {
        const file = join(mkdtempSync(join(tmpdir(), "hh-ver-")), "hh-cli.tgz");
        writeFileSync(file, "one");
        const first = await readCliPackageVersion(file);
        expect(first).toMatchObject({ sha256: createHash("sha256").update("one").digest("hex"), size: 3 });
        writeFileSync(file, "second");
        expect((await readCliPackageVersion(file))?.sha256).toBe(createHash("sha256").update("second").digest("hex"));
    });

    it("is null when the package isn't built", async () => {
        expect(await readCliPackageVersion(null)).toBeNull();
        expect(await readCliPackageVersion(join(tmpdir(), "nope-hh-cli.tgz"))).toBeNull();
    });
});
