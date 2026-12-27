import { describe, expect, it } from "vitest";

import { type AskQuestion, allAnswered, answer, askQuestions, decide, decisionMethod, pendingRequests, togglePick } from "./permissionModel";

const state = (requests: unknown) => JSON.stringify({ requests });

describe("pendingRequests", () => {
    it("lists requests oldest first and skips broken ones", () => {
        const list = pendingRequests(
            state({
                b: { tool: "Bash", arguments: { command: "ls" }, createdAt: 2, occurrenceId: "o-b" },
                a: { tool: "Edit", arguments: {}, createdAt: 1 },
                bad: { arguments: {} },
            }),
        );
        expect(list.map((r) => r.id)).toEqual(["a", "b"]);
        expect(list[1]).toMatchObject({ tool: "Bash", occurrenceId: "o-b", args: { command: "ls" } });
    });

    it("survives empty and garbage state", () => {
        expect(pendingRequests(null)).toEqual([]);
        expect(pendingRequests("nope")).toEqual([]);
        expect(pendingRequests(JSON.stringify({}))).toEqual([]);
    });
});

describe("decisions", () => {
    const req = { id: "r", occurrenceId: "o", tool: "Bash", args: {}, createdAt: 0 };

    it("builds allow, allow-for-session and deny", () => {
        expect(decide(req, "allow")).toEqual({ id: "r", occurrenceId: "o", approved: true, decision: "approved" });
        expect(decide(req, "allow-session")).toMatchObject({ approved: true, decision: "approved_for_session" });
        expect(decide(req, "deny")).toMatchObject({ approved: false, decision: "denied" });
    });

    it("uses the occurrence method only when there is an occurrence id", () => {
        expect(decisionMethod(decide(req, "allow"))).toBe("session.permission.respondToOccurrence.v1");
        expect(decisionMethod(decide({ ...req, occurrenceId: undefined }, "allow"))).toBe("permission");
    });
});

describe("AskUserQuestion", () => {
    const req = {
        id: "q",
        tool: "AskUserQuestion",
        createdAt: 0,
        args: {
            questions: [
                { question: "Which db?", header: "DB", options: [{ label: "SQLite" }, { label: "Postgres", description: "server" }] },
                { question: "Extras?", multiSelect: true, options: [{ label: "A" }, { label: "B" }] },
            ],
        },
    };

    it("parses questions, and ignores other tools", () => {
        const qs = askQuestions(req)!;
        expect(qs).toHaveLength(2);
        expect(qs[0]!).toMatchObject({ header: "DB", multiSelect: false });
        expect(qs[0]!.options[1]).toEqual({ label: "Postgres", description: "server" });
        expect(askQuestions({ ...req, tool: "Bash" })).toBeNull();
    });

    it("single select replaces, multi select toggles, answers join", () => {
        const [single, multi] = askQuestions(req)! as [AskQuestion, AskQuestion];
        let picks = togglePick({}, single, "SQLite");
        picks = togglePick(picks, single, "Postgres");
        expect(allAnswered([single, multi], picks)).toBe(false);
        picks = togglePick(picks, multi, "A");
        picks = togglePick(picks, multi, "B");
        picks = togglePick(picks, multi, "A");
        picks = togglePick(picks, multi, "A");
        expect(allAnswered([single, multi], picks)).toBe(true);
        expect(answer(req, picks).answers).toEqual({ "Which db?": "Postgres", "Extras?": "B, A" });
    });
});
