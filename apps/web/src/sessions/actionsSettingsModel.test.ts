import { describe, expect, it } from "vitest";

import { ACTION_CATALOG } from "./actionCatalog";
import {
    actionAllowed,
    actionBlocked,
    actionGroup,
    actionOn,
    groupedActions,
    withActionAllowed,
    withActionOn,
    withActionsReset,
} from "./actionsSettingsModel";

const stop = ACTION_CATALOG.find((a) => a.id === "session.stop")!;

describe("defaults", () => {
    it("blocks the protocol's default actions for in-session agents only", () => {
        expect(actionAllowed({}, "session.stop", "session_agent")).toBe(false);
        expect(actionAllowed({}, "session.stop", "mcp")).toBe(true);
        expect(actionAllowed({}, "session.list", "session_agent")).toBe(true);
        expect(actionBlocked({}, stop)).toEqual(["session_agent"]);
    });

    it("treats a stored record as the whole truth and reads the legacy CLI surface", () => {
        const s = { actionsSettingsV1: { v: 1, actions: { "session.list": { disabledSurfaces: ["session_control_cli"] } } } };
        expect(actionAllowed(s, "session.stop", "session_agent")).toBe(true);
        expect(actionAllowed(s, "session.list", "cli")).toBe(false);
    });
});

describe("changing an action", () => {
    it("writes the defaults along with the first change and drops entries back at plain", () => {
        let s = withActionAllowed({}, "session.list", "mcp", false);
        const actions = (s.actionsSettingsV1 as { actions: Record<string, unknown> }).actions;
        expect(actions["session.stop"]).toEqual({ disabledSurfaces: ["session_agent"] });
        expect(actions["session.list"]).toEqual({ disabledSurfaces: ["mcp"] });
        s = withActionAllowed(s, "session.list", "mcp", true);
        expect((s.actionsSettingsV1 as { actions: Record<string, unknown> }).actions).not.toHaveProperty("session.list");
        s = withActionAllowed(s, "session.stop", "session_agent", true);
        expect(actionAllowed(s, "session.stop", "session_agent")).toBe(true);
    });

    it("switches a whole action off and keeps fields the page doesn't edit", () => {
        const s0 = { actionsSettingsV1: { v: 1, actions: { "session.stop": { approvalRequiredSurfaces: ["mcp"] } } } };
        const s = withActionOn(s0, "session.stop", false);
        expect(actionOn(s, "session.stop")).toBe(false);
        expect(actionAllowed(s, "session.stop", "cli")).toBe(false);
        expect(actionBlocked(s, stop)).toBe("all");
        const back = withActionOn(s, "session.stop", true);
        expect((back.actionsSettingsV1 as { actions: Record<string, unknown> }).actions["session.stop"]).toEqual({ approvalRequiredSurfaces: ["mcp"] });
        expect(withActionsReset({ ...s, other: 1 })).toEqual({ other: 1 });
    });
});

describe("grouping", () => {
    it("groups by id and filters by search", () => {
        expect(actionGroup("execution.run.get")).toBe("runs");
        expect(actionGroup("sessions.spawn.profiles.list")).toBe("sessions");
        expect(actionGroup("approval.request.create")).toBe("other");
        const all = groupedActions("");
        expect(all.reduce((n, [, l]) => n + l.length, 0)).toBe(ACTION_CATALOG.length);
        expect(groupedActions("memory").map(([g]) => g)).toContain("memory");
        expect(groupedActions("zzzz-nothing")).toEqual([]);
    });
});
