import { describe, expect, it } from "vitest";

import type { MachineInfo } from "@/sessions/newSessionModel";
import { projectKey } from "@/sessions/projectsModel";
import { defaultLayout } from "./officeModel";
import { deskAtTile, deskProjectChoices, deskSummary, deskTagText, parseDeskTarget } from "./deskConfigModel";

const machines: MachineInfo[] = [
    { id: "m1", host: "devbox", platform: "linux", homeDir: "/home/user", cliVersion: "0.2.10", online: true, activeAt: 100 },
    { id: "m2", host: "laptop", platform: "linux", homeDir: "/home/developer", cliVersion: "0.2.10", online: false, activeAt: 50 },
];

describe("deskConfigModel", () => {
    it("parses machine + path desk targets", () => {
        expect(parseDeskTarget(projectKey("m1", "/home/user/services/haloHive/"))).toEqual({ machineId: "m1", path: "/home/user/services/haloHive" });
    });

    it("offers bookmarked projects, plus the desk's own folder when it is no longer bookmarked", () => {
        const bookmarked = [{ machineId: "m1", path: "/workspace/haloHive" }];
        expect(deskProjectChoices(bookmarked, null, machines)).toEqual([
            { key: projectKey("m1", "/workspace/haloHive"), name: "haloHive", host: "devbox", machineId: "m1", path: "/workspace/haloHive" },
        ]);
        expect(deskProjectChoices(bookmarked, projectKey("m1", "/workspace/haloHive"), machines)).toHaveLength(1);
        const old = deskProjectChoices(bookmarked, projectKey("m2", "/srv/app"), machines);
        expect(old.map((c) => [c.name, c.host])).toEqual([
            ["haloHive", "devbox"],
            ["app", "laptop"],
        ]);
    });

    it("returns null for empty or malformed desk targets", () => {
        expect(parseDeskTarget(null)).toBeNull();
        expect(parseDeskTarget("")).toBeNull();
        expect(parseDeskTarget("only-machine")).toBeNull();
        expect(parseDeskTarget("\u0000/path")).toBeNull();
        expect(parseDeskTarget("m1\u0000")).toBeNull();
    });

    it("builds readable summaries and canvas tags with machine names", () => {
        const key = projectKey("m1", "/workspace/haloHive");
        expect(deskSummary(key, machines)).toEqual({
            folder: "haloHive",
            path: "/workspace/haloHive",
            machineId: "m1",
            machineName: "devbox",
        });
        expect(deskTagText(key, machines)).toBe("haloHive · devbox");
        expect(deskTagText(projectKey("gone", "/srv/app"), machines)).toBe("app");
        expect(deskTagText(null, machines)).toBeNull();
    });

    it("finds a desk under any tile of its 2x2 footprint and ignores other furniture", () => {
        const layout = defaultLayout();
        // first default desk is at col=2, row=3 (2x2 -> cols 2..3, rows 3..4)
        const d0 = deskAtTile(layout, 2, 3);
        expect(d0?.kind).toBe("desk");
        expect(deskAtTile(layout, 3, 4)?.id).toBe(d0?.id);
        // sofa is at col=16, row=4 -> not a desk
        expect(deskAtTile(layout, 16, 4)).toBeNull();
        // open floor -> null
        expect(deskAtTile(layout, 5, 5)).toBeNull();

        // specialty wide desks (e.g. 4x2 executiveDesk at col=4..7, row=11..12) are detected across their whole footprint
        const withSpecial = { ...layout, items: [...layout.items, { id: "exec-1", kind: "executiveDesk" as const, col: 4, row: 11 }] };
        expect(deskAtTile(withSpecial, 7, 12)?.id).toBe("exec-1");
    });
});
