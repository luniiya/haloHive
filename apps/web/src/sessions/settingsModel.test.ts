import { describe, expect, it } from "vitest";

import {
    defaultPermissionMode,
    enterSends,
    withDefaultPermissionMode,
    withEnterSends,
    busySend,
    withBusySend,
    busyRequestedAction,
    sessionSettings,
    suggestedRepliesEnabled,
    titleUpdateMode,
    usageLimitSettings,
    withSessionSetting,
    withSuggestedReplies,
    withTitleUpdateMode,
    withUsageLimitSettings,
    machineTerminalOverride,
    terminalHost,
    terminalSpawnOptions,
    tmuxSettings,
    withMachineTerminalHost,
    withTerminalHost,
    withTmuxSettings,
} from "./settingsModel";

describe("suggested replies setting", () => {
    it("is off by default and for junk", () => {
        expect(suggestedRepliesEnabled({})).toBe(false);
        expect(suggestedRepliesEnabled({ codingPromptBehaviorV1: "x" })).toBe(false);
        expect(suggestedRepliesEnabled({ codingPromptBehaviorV1: { responseOptions: "disabled" } })).toBe(false);
        expect(suggestedRepliesEnabled({ codingPromptBehaviorV1: { responseOptions: "agent" } })).toBe(true);
    });

    it("toggles without dropping other settings", () => {
        const start = { theme: "dark", codingPromptBehaviorV1: { v: 1, sessionTitleUpdates: "ongoing" } };
        const on = withSuggestedReplies(start, true);
        expect(on).toEqual({ theme: "dark", codingPromptBehaviorV1: { v: 1, sessionTitleUpdates: "ongoing", responseOptions: "agent" } });
        expect(suggestedRepliesEnabled(withSuggestedReplies(on, false))).toBe(false);
        expect(withSuggestedReplies({}, true).codingPromptBehaviorV1).toEqual({ v: 1, sessionTitleUpdates: "initial", responseOptions: "agent" });
    });
});

describe("title updates", () => {
    it("reads the protocol default, the legacy alias and junk", () => {
        expect(titleUpdateMode({})).toBe("initial");
        expect(titleUpdateMode({ codingPromptBehaviorV1: { sessionTitleUpdates: "agent" } })).toBe("ongoing");
        expect(titleUpdateMode({ codingPromptBehaviorV1: { sessionTitleUpdates: "nope" } })).toBe("initial");
    });

    it("writes without touching suggested replies", () => {
        const s = withTitleUpdateMode(withSuggestedReplies({}, true), "disabled");
        expect(s.codingPromptBehaviorV1).toEqual({ v: 1, sessionTitleUpdates: "disabled", responseOptions: "agent" });
        expect(withTitleUpdateMode({}, "ongoing").codingPromptBehaviorV1).toEqual({ v: 1, sessionTitleUpdates: "ongoing", responseOptions: "disabled" });
    });
});

describe("usage limit settings", () => {
    it("defaults to ask + standard prompt", () => {
        expect(usageLimitSettings({ usageLimitRecoverySettingsV1: 3 })).toEqual({ mode: "ask", resumePromptMode: "standard", customResumePrompt: "" });
    });

    it("writes only the strict schema keys and trims the custom prompt", () => {
        const s = withUsageLimitSettings({ usageLimitRecoverySettingsV1: { mode: "ask", junk: 1 }, other: 1 }, { mode: "auto_wait", resumePromptMode: "custom", customResumePrompt: "  go on  " });
        expect(s).toEqual({
            other: 1,
            usageLimitRecoverySettingsV1: { v: 1, mode: "auto_wait", promptMode: "standard", resumePromptMode: "custom", customResumePrompt: "go on" },
        });
        expect(withUsageLimitSettings(s, { customResumePrompt: " " }).usageLimitRecoverySettingsV1).not.toHaveProperty("customResumePrompt");
        expect(withUsageLimitSettings({}, { customResumePrompt: "x".repeat(3000) }).usageLimitRecoverySettingsV1).toMatchObject({ customResumePrompt: "x".repeat(2000) });
    });
});

describe("session settings", () => {
    it("falls back to protocol defaults", () => {
        expect(sessionSettings({ sessionPendingQueueDrainMode: "bad", scmIncludeCoAuthoredBy: "yes" })).toEqual({
            queueDrain: "one_at_a_time",
            queueTiming: "after_foreground_ready",
            notifyParentOnRunEnd: false,
            coAuthoredBy: false,
        });
    });

    it("writes the CLI's key names", () => {
        let s = withSessionSetting({ a: 1 }, "queueDrain", "drain_all");
        s = withSessionSetting(s, "queueTiming", "after_runtime_idle");
        s = withSessionSetting(s, "notifyParentOnRunEnd", true);
        s = withSessionSetting(s, "coAuthoredBy", true);
        expect(s).toEqual({
            a: 1,
            sessionPendingQueueDrainMode: "drain_all",
            sessionPendingQueueDeliveryTiming: "after_runtime_idle",
            executionRunsNotifyParentOnCompletionDefault: true,
            scmIncludeCoAuthoredBy: true,
        });
        expect(sessionSettings(s)).toEqual({ queueDrain: "drain_all", queueTiming: "after_runtime_idle", notifyParentOnRunEnd: true, coAuthoredBy: true });
    });
});

describe("composer and permission defaults", () => {
    it("enter sends on keyboards unless off, on touch only when on", () => {
        expect(enterSends({}, false)).toBe(true);
        expect(enterSends({}, true)).toBe(false);
        const s = withEnterSends(withEnterSends({}, false, false), true, true);
        expect(s).toEqual({ agentInputEnterToSend: false, agentInputEnterToSendNative: true });
        expect([enterSends(s, false), enterSends(s, true)]).toEqual([false, true]);
    });

    it("reads and writes per-agent target keys", () => {
        expect(defaultPermissionMode({}, "claude")).toBe("default");
        expect(defaultPermissionMode({ sessionDefaultPermissionModeByTargetKey: { "agent:claude": "nope" } }, "claude")).toBe("default");
        const s = withDefaultPermissionMode({ sessionDefaultPermissionModeByTargetKey: { "agent:codex": "yolo" } }, "claude", "acceptEdits");
        expect(s.sessionDefaultPermissionModeByTargetKey).toEqual({ "agent:codex": "yolo", "agent:claude": "acceptEdits" });
        expect(defaultPermissionMode(s, "codex")).toBe("yolo");
    });
});

describe("terminal host", () => {
    it("follows the legacy tmux switch until a host is chosen", () => {
        expect(terminalHost({}, null)).toBe("none");
        expect(terminalHost({ sessionTerminalHost: "legacy", sessionUseTmux: true }, null)).toBe("tmux");
        expect(terminalHost({ sessionTerminalHost: "zellij", sessionUseTmux: true }, "m1")).toBe("zellij");
        expect(withTerminalHost({}, "tmux")).toEqual({ sessionTerminalHost: "tmux", sessionUseTmux: true });
    });

    it("lets a machine override the account default and clears it again", () => {
        const base = withTerminalHost({}, "tmux");
        const off = withMachineTerminalHost(base, "m1", "none");
        expect(terminalHost(off, "m1")).toBe("none");
        expect(terminalHost(off, "m2")).toBe("tmux");
        const z = withMachineTerminalHost(off, "m1", "herdr");
        expect(machineTerminalOverride(z, "m1")).toBe("herdr");
        expect(z.sessionTerminalHostByMachineId).toEqual({ m1: "herdr" });
        const back = withMachineTerminalHost(z, "m1", null);
        expect(machineTerminalOverride(back, "m1")).toBeNull();
        expect(back.sessionTmuxByMachineId).toEqual({});
        expect(back.sessionTerminalHostByMachineId).toEqual({});
    });

    it("a tmux pick on the machine wins over a stale non-tmux entry", () => {
        expect(terminalHost({ sessionTmuxByMachineId: { m1: { useTmux: true, sessionName: "", isolated: true, tmpDir: null } }, sessionTerminalHostByMachineId: { m1: "zellij" } }, "m1")).toBe("tmux");
    });

    it("builds the daemon's spawn option", () => {
        expect(terminalSpawnOptions({}, "m1")).toBeNull();
        expect(terminalSpawnOptions(withTerminalHost({}, "zellij"), "m1")).toEqual({ mode: "zellij" });
        expect(terminalSpawnOptions(withTerminalHost({}, "herdr"), null)).toEqual({ mode: "herdr", herdr: { sessionName: "default" } });
        const tmux = withTmuxSettings(withTerminalHost({}, "tmux"), { sessionName: " work ", isolated: false, tmpDir: " /tmp/t " });
        expect(terminalSpawnOptions(tmux, "m1")).toEqual({ mode: "tmux", tmux: { sessionName: "work", isolated: false, tmpDir: "/tmp/t" } });
        const own = { ...tmux, sessionTmuxByMachineId: { m1: { useTmux: true, sessionName: "", isolated: true, tmpDir: null } } };
        // an empty machine name means "the current tmux session"; a missing tmpDir falls back to the account one
        expect(terminalSpawnOptions(own, "m1")).toEqual({ mode: "tmux", tmux: { sessionName: "", isolated: true, tmpDir: "/tmp/t" } });
    });

    it("reads tmux defaults and drops junk", () => {
        expect(tmuxSettings({})).toEqual({ sessionName: "happy", isolated: true, tmpDir: "" });
        expect(tmuxSettings({ sessionTmuxSessionName: 4, sessionTmuxIsolated: "no", sessionTmuxTmpDir: null })).toEqual({ sessionName: "happy", isolated: true, tmpDir: "" });
        expect(withTmuxSettings({}, { tmpDir: "  " }).sessionTmuxTmpDir).toBeNull();
    });
});

describe("messages sent while the agent is busy", () => {
    it("steers into the running answer by default", () => {
        expect(busySend({})).toBe("steer");
        expect(busyRequestedAction({})).toEqual({ v: 1, kind: "steer_if_active" });
    });

    it("waits for the answer to finish when set to wait, under the old app's key", () => {
        const s = withBusySend({}, "wait");
        expect(s).toEqual({ sessionBusySteerSendPolicy: "server_pending" });
        expect(busyRequestedAction(s)).toEqual({ v: 1, kind: "enqueue" });
        expect(withBusySend(s, "steer")).toEqual({ sessionBusySteerSendPolicy: "steer_immediately" });
    });
});
