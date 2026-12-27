import { describe, expect, it } from "vitest";

import type { SessionRow } from "@/api/sessions";
import {
    filterProjectGroups,
    groupByProject,
    isProject,
    projectName,
    projectsOf,
    shortPath,
    splitByRunning,
    suggestedProjectsEnabled,
    suggestProjects,
    withProjectToggled,
    withSuggestedProjects,
} from "./projectsModel";

const row = (id: string, machineId: string, path: string, active: boolean, at: number, archivedAt: number | null = null): SessionRow =>
    ({
        id,
        seq: 0,
        createdAt: at,
        updatedAt: at,
        active,
        activeAt: at,
        archivedAt,
        metadata: JSON.stringify({ machineId, path, homeDir: "/home/a" }),
        metadataVersion: 1,
        agentState: null,
        agentStateVersion: 0,
    }) as SessionRow;

describe("projects in settings", () => {
    it("toggles a bookmark on and off, treating a trailing slash as the same folder", () => {
        const on = withProjectToggled({ other: 1 }, "m1", "/home/a/x/", 5);
        expect(projectsOf(on)).toEqual([{ machineId: "m1", path: "/home/a/x", addedAt: 5 }]);
        expect(isProject(on, "m1", "/home/a/x")).toBe(true);
        expect(on.other).toBe(1);
        expect(projectsOf(withProjectToggled(on, "m1", "/home/a/x"))).toEqual([]);
    });

    it("keeps the same folder on two machines as two projects", () => {
        const s = withProjectToggled(withProjectToggled({}, "m1", "/x"), "m2", "/x");
        expect(projectsOf(s)).toHaveLength(2);
    });

    it("ignores junk and duplicates in stored data", () => {
        expect(projectsOf({ halohiveProjects: [{ machineId: "m", path: "/x" }, { machineId: "m", path: "/x/" }, { path: "/y" }, 3] })).toHaveLength(1);
        expect(projectsOf({})).toEqual([]);
    });

    it("has the suggested row on by default", () => {
        expect(suggestedProjectsEnabled({})).toBe(true);
        expect(suggestedProjectsEnabled(withSuggestedProjects({}, false))).toBe(false);
    });
});

describe("groupByProject", () => {
    it("puts each project's running and stopped sessions under it, and empty projects stay", () => {
        const projects = projectsOf(withProjectToggled(withProjectToggled({}, "m1", "/home/a/x"), "m1", "/home/a/empty"));
        const rows = [row("a", "m1", "/home/a/x", true, 3), row("b", "m1", "/home/a/x", false, 2), row("c", "m2", "/home/a/x", true, 9), row("d", "m1", "/home/a/x", false, 1, 99)];
        const [x, empty] = groupByProject(projects, rows);
        expect(x!.running.map((r) => r.id)).toEqual(["a"]);
        expect(x!.stopped.map((r) => r.id)).toEqual(["b"]);
        expect(empty!.running).toEqual([]);
        expect(empty!.stopped).toEqual([]);
    });
});

describe("suggestProjects", () => {
    it("offers recent unbookmarked folders once each, newest first", () => {
        const projects = projectsOf(withProjectToggled({}, "m1", "/home/a/x"));
        const rows = [row("a", "m1", "/home/a/x", true, 9), row("b", "m1", "/home/a/y", false, 2), row("c", "m1", "/home/a/y", false, 5), row("d", "m2", "/z", false, 4)];
        expect(suggestProjects(projects, rows).map((s) => `${s.machineId}:${s.path}:${s.lastAt}`)).toEqual(["m1:/home/a/y:5", "m2:/z:4"]);
    });
});

describe("helpers", () => {
    it("shortens paths and names projects by their folder", () => {
        expect(shortPath("/home/a/x", "/home/a")).toBe("~/x");
        expect(shortPath("/srv/x", "/home/a")).toBe("/srv/x");
        expect(projectName("/home/a/code/x/")).toBe("x");
    });

    it("splits running from stopped", () => {
        const { running, stopped } = splitByRunning([row("a", "m", "/x", true, 1), row("b", "m", "/x", false, 1)]);
        expect(running.map((r) => r.id)).toEqual(["a"]);
        expect(stopped.map((r) => r.id)).toEqual(["b"]);
    });
});

describe("filterProjectGroups", () => {
    const p = (path: string) => ({ machineId: "m1", path, addedAt: 0 });
    const groups = [
        { project: p("/home/a/haloHive"), running: [row("r1", "m1", "/home/a/haloHive", true, 1)], stopped: [row("s1", "m1", "/home/a/haloHive", false, 1)] },
        { project: p("/home/a/blog"), running: [], stopped: [row("s2", "m1", "/home/a/blog", false, 1)] },
    ];
    const where = () => "devbox · ~/x";
    const none = () => false;

    it("keeps everything for a blank query", () => {
        expect(filterProjectGroups(groups, " ", where, none)).toEqual(groups);
    });
    it("keeps a project whose name or machine matches, with all its sessions", () => {
        expect(filterProjectGroups(groups, "halohive", where, none)).toEqual([groups[0]]);
        expect(filterProjectGroups(groups, "devbox", where, none)).toEqual(groups);
    });
    it("otherwise keeps only projects with matching sessions, narrowed to them", () => {
        const out = filterProjectGroups(groups, "zzz", where, (r) => r.id === "s1");
        expect(out).toEqual([{ project: groups[0]!.project, running: [], stopped: [groups[0]!.stopped[0]] }]);
    });
});
