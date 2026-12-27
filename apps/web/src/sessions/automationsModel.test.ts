import { expect, it } from "vitest";

import { automationBody, draftProblems, intervalParts, looksLikeCron, readTemplate, scheduleBody, scheduleDraft, sortAutomations, type Automation, type AutomationDraft } from "./automationsModel";

const draft = (o: Partial<AutomationDraft> = {}): AutomationDraft => ({
    name: "Nightly review",
    machineId: "m1",
    directory: "/home/a/proj",
    agent: "claude",
    permissionMode: "default",
    prompt: "Review today's commits",
    schedule: { kind: "interval", every: 1, unit: "days" },
    enabled: true,
    ...o,
});

it("intervalParts picks the largest whole unit", () => {
    expect(intervalParts(86_400_000)).toEqual({ every: 1, unit: "days" });
    expect(intervalParts(7_200_000)).toEqual({ every: 2, unit: "hours" });
    expect(intervalParts(5_400_000)).toEqual({ every: 90, unit: "minutes" });
});

it("schedule drafts round-trip", () => {
    for (const d of [{ kind: "interval", every: 3, unit: "hours" }, { kind: "cron", expr: "0 9 * * 1-5" }, { kind: "manual" }] as const) {
        const body = scheduleBody(d, "Europe/Berlin") as never;
        expect(scheduleDraft(body)).toEqual(d);
    }
    expect(scheduleBody({ kind: "cron", expr: " 0  9 * * * " }, "UTC")).toEqual({ kind: "cron", scheduleExpr: "0 9 * * *", timezone: "UTC" });
});

it("looksLikeCron wants five fields", () => {
    expect(looksLikeCron("*/15 * * * *")).toBe(true);
    expect(looksLikeCron("0 9 * *")).toBe(false);
    expect(looksLikeCron("@daily")).toBe(false);
});

it("automationBody builds a plain template the daemon accepts, and readTemplate reads it back", () => {
    const body = automationBody(draft(), "UTC", 5);
    expect(body).toMatchObject({ name: "Nightly review", targetType: "new_session", schedule: { kind: "interval", everyMs: 86_400_000 }, assignments: [{ machineId: "m1", enabled: true, priority: 0 }] });
    const tpl = JSON.parse(body.templateCiphertext as string);
    expect(tpl.kind).toBe("halohive_automation_template_plain_v1");
    expect(tpl.payload).toMatchObject({ directory: "/home/a/proj", backendTarget: { kind: "builtInAgent", agentId: "claude" }, prompt: "Review today's commits", sessionEncryptionMode: "plain" });
    expect(readTemplate(body.templateCiphertext as string)).toEqual({ directory: "/home/a/proj", agent: "claude", permissionMode: "default", prompt: "Review today's commits", existingSessionId: null });
    expect(readTemplate('{"kind":"halohive_automation_template_encrypted_v1","payloadCiphertext":"x"}')).toBeNull();
    expect(readTemplate("nope")).toBeNull();
});

it("draftProblems", () => {
    expect(draftProblems(draft())).toEqual([]);
    expect(draftProblems(draft({ name: " ", directory: "proj", prompt: "", schedule: { kind: "cron", expr: "x" } }))).toEqual(["name", "folder", "prompt", "cron"]);
    expect(draftProblems(draft({ schedule: { kind: "interval", every: 0, unit: "minutes" } }))).toEqual(["interval"]);
});

it("sortAutomations: enabled first, soonest next run", () => {
    const a = (id: string, enabled: boolean, nextRunAt: number | null) => ({ id, name: id, enabled, nextRunAt }) as Automation;
    expect(sortAutomations([a("p", false, 1), a("late", true, 9), a("manual", true, null), a("soon", true, 2)]).map((x) => x.id)).toEqual(["soon", "late", "manual", "p"]);
});
