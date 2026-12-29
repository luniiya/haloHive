import { describe, expect, it } from "vitest";

import { agentMood } from "./agentCardModel";
import { isAsleep } from "./sleepModel";
import { assignAgents, bubbleOf, IDLE_LEAVE_MS, lookOf, parseAgents, toOfficeSessions, type OfficeSession } from "./agentsModel";
import { blockedGrid, defaultLayout, seatsOf, type Seat } from "./officeModel";
import { goalsFor, retarget, step } from "./walkModel";

const seat = (id: string, kind: Seat["kind"], project: string | null = null): Seat => ({ id, kind, itemId: id, x: 0, y: 0, layer: "behind", project });
const desks = [seat("d1", "desk"), seat("d2", "desk"), seat("p1", "desk", "proj")];
const sofas = [seat("s1", "rest"), seat("s2", "rest")];
const seats = [...desks, ...sofas];
const sess = (id: string, harness: string, busy = true, project: string | null = null): OfficeSession => ({ id, harness, project, busy, working: busy, needsYou: false, title: id });

describe("assignAgents", () => {
    it("keeps the saved rest start across reloads and leaves at exactly 24 hours", () => {
        const working = assignAgents([], [sess("a", "codex")], seats, 0);
        const idle = parseAgents(JSON.stringify(assignAgents(working, [], seats, 100)));
        const deadline = 100 + 24 * 60 * 60 * 1000;
        expect(assignAgents(idle, [], seats, deadline - 1)).toEqual(idle);
        expect(assignAgents(idle, [], seats, deadline)).toEqual([]);
        expect(assignAgents(idle, [], seats, deadline + 1)).toEqual([]);
    });

    it("walks an expired agent out through the door", () => {
        const layout = defaultLayout();
        const blocked = blockedGrid(layout);
        const places = seatsOf(layout);
        const idle = assignAgents(assignAgents([], [sess("a", "codex")], places, 0), [], places, 1);
        const placed = retarget(layout, blocked, [], idle, goalsFor(layout, blocked, idle, places), true);
        const next = assignAgents(idle, [], places, IDLE_LEAVE_MS + 1);
        let walker = retarget(layout, blocked, placed, next, new Map(), false)[0]!;
        expect(walker.goal.kind).toBe("leave");
        for (let i = 0; i < 1200 && !walker.gone; i++) walker = step(walker, 0.05);
        expect(walker.gone).toBe(true);
    });

    it("cancels departure for a new task and starts a full day when it ends", () => {
        const working = assignAgents([], [sess("a", "codex")], seats, 0);
        const idle = assignAgents(working, [], seats, 10);
        const next = [sess("b", "codex")];
        const resumed = assignAgents(idle, next, seats, IDLE_LEAVE_MS);
        expect(resumed[0]).toMatchObject({ id: idle[0]!.id, sessionId: "b" });
        const later = assignAgents(resumed, next, seats, 3 * IDLE_LEAVE_MS);
        expect(later).toHaveLength(1);
        const end = 3 * IDLE_LEAVE_MS + 1;
        const resting = assignAgents(later, [], seats, end);
        expect(resting[0]!.lastWorkedAt).toBe(end);
        expect(assignAgents(resting, [], seats, end + IDLE_LEAVE_MS - 1)).toEqual(resting);
        expect(assignAgents(resting, [], seats, end + IDLE_LEAVE_MS)).toEqual([]);
    });

    it("brings in one agent per busy session, at a desk", () => {
        const a = assignAgents([], [sess("a", "claude"), sess("b", "codex")], seats, 0);
        expect(a.map((x) => [x.id, x.sessionId])).toEqual([
            ["claude-1", "a"],
            ["codex-1", "b"],
        ]);
        expect(a.map((x) => x.seatId).sort()).toEqual(["d1", "d2"]);
    });

    it("sends an agent to a sofa when its task is done, and to its session's desk again when it resumes", () => {
        const one = assignAgents([], [sess("a", "claude")], seats, 0);
        const rest = assignAgents(one, [sess("a", "claude", false)], seats, 10);
        expect(rest.map((x) => [x.id, x.sessionId, x.lastSessionId, x.lastWorkedAt])).toEqual([["claude-1", null, "a", 10]]);
        expect(["s1", "s2"]).toContain(rest[0]!.seatId);
        expect(assignAgents(rest, [], seats, 20).map((x) => [x.id, x.seatId])).toEqual([["claude-1", rest[0]!.seatId]]);
        const back = assignAgents(rest, [sess("a", "claude")], seats, 30);
        expect(back.map((x) => [x.id, x.sessionId])).toEqual([["claude-1", "a"]]);
        expect(["d1", "d2"]).toContain(back[0]!.seatId);
    });

    it("hands a new task to the agent that last worked on that session", () => {
        const two = assignAgents([], [sess("a", "claude"), sess("b", "claude")], seats, 0);
        const resting = assignAgents(two, [], seats, 10);
        const b = assignAgents(resting, [sess("b", "claude")], seats, 20);
        expect(b.find((x) => x.sessionId === "b")!.id).toBe(two.find((x) => x.sessionId === "b")!.id);
    });

    it("lets resters keep their sofa spot and stand when sofas are full", () => {
        const three = assignAgents([], [sess("a", "claude"), sess("b", "claude"), sess("c", "claude")], seats, 0);
        const rest = assignAgents(three, [], seats, 10);
        expect(rest.map((x) => x.seatId ?? "none").sort()).toEqual(["none", "s1", "s2"]);
        expect(assignAgents(rest, [], seats, 20).map((x) => x.seatId)).toEqual(rest.map((x) => x.seatId));
    });

    const row = { id: "a", harness: "codex", project: null, title: "A", archived: false };

    it("keeps a finished worker through archive and list removal without renewing its deadline", () => {
        const working = assignAgents([], toOfficeSessions([{ ...row, status: "working" }]), seats, 0);
        const idle = assignAgents(working, toOfficeSessions([{ ...row, status: "offline", quietSince: 10 }]), seats, 20);
        const archived = toOfficeSessions([{ ...row, status: "offline", archived: true, quietSince: 30 }]);
        expect(idle).toMatchObject([{ id: "codex-1", sessionId: null, lastWorkedAt: 10 }]);
        expect(assignAgents(idle, archived, seats, 30)).toEqual(idle);
        const restored = parseAgents(JSON.stringify(idle));
        expect(assignAgents(restored, [], seats, 10 + IDLE_LEAVE_MS - 1)).toEqual(idle);
        expect(assignAgents(restored, [], seats, 10 + IDLE_LEAVE_MS)).toEqual([]);
    });

    it("does not grant a stale saved assignment another day when its row is missing", () => {
        const saved = parseAgents(JSON.stringify(assignAgents([], [sess("a", "codex")], seats, 1)));
        expect(assignAgents(saved, [], seats, IDLE_LEAVE_MS + 1)).toEqual([]);
    });

    const quietSince = 1234;
    const online = toOfficeSessions([{ ...row, status: "online", quietSince }]);
    const deadline = quietSince + 300_000;

    it("keeps an idle online worker seated at 4:59 and releases it at exactly 5:00 without a session update", () => {
        const seated = assignAgents([], online, seats, deadline - 1000);
        const agent = seated[0]!;
        expect(agent.sessionId).toBe(row.id);
        expect(desks.map((d) => d.id)).toContain(agent.seatId);
        expect(agentMood(agent, online[0]!, isAsleep(agent, online[0], deadline - 1000))).toBe("idle");
        const before = assignAgents(seated, online, seats, deadline - 1);
        expect(before[0]?.sessionId).toBe(row.id);
        const idle = assignAgents(before, online, seats, deadline);
        expect(idle).toMatchObject([{ id: agent.id, sessionId: null }]);
        expect(sofas.map((s) => s.id)).toContain(idle[0]?.seatId);
        const next = toOfficeSessions([{ ...row, id: "b", status: "working" }]);
        expect(assignAgents(idle, [...online, ...next], seats, deadline + 1)).toMatchObject([{ id: agent.id, sessionId: "b" }]);
    });

    it.each(["online", "working"] as const)("returns to the desk on renewed %s activity", (status) => {
        const seated = assignAgents([], online, seats, quietSince);
        const idle = assignAgents(seated, online, seats, deadline);
        const resumed = toOfficeSessions([{ ...row, status, quietSince: status === "online" ? deadline : quietSince }]);
        expect(assignAgents(idle, resumed, seats, deadline + 1)).toMatchObject([
            { id: seated[0]!.id, sessionId: row.id, seatId: seated[0]!.seatId },
        ]);
    });

    it.each(["working", "needs-you", "online"] as const)("keeps %s seated without an expiry until offline", (status) => {
        const live = toOfficeSessions([{ ...row, status, ...(status !== "online" && { quietSince }) }]);
        const seated = assignAgents([], live, seats, quietSince);
        const later = assignAgents(seated, live, seats, IDLE_LEAVE_MS);
        expect(later[0]?.sessionId).toBe(row.id);
        expect(desks.map((d) => d.id)).toContain(later[0]?.seatId);
        const offline = toOfficeSessions([{ ...row, status: "offline", quietSince: IDLE_LEAVE_MS }]);
        expect(assignAgents(later, offline, seats, IDLE_LEAVE_MS)).toMatchObject([{ sessionId: null }]);
    });

    it("keeps and reuses the full concurrent pool even without sofas", () => {
        const rows = Array.from({ length: 7 }, (_, i) => ({ ...row, id: String(i), status: "working" as const }));
        const workers = assignAgents([], toOfficeSessions(rows), [], 0);
        expect(new Set(workers.map((a) => a.id)).size).toBe(rows.length);
        const archived = toOfficeSessions(rows.map((r) => ({ ...r, status: "offline", archived: true, quietSince: 10 })));
        const idle = assignAgents(workers, archived, [], 10);
        expect(idle).toHaveLength(rows.length);
        expect(idle.every((a) => a.sessionId === null)).toBe(true);
        expect(assignAgents(idle, archived, [], 9 + IDLE_LEAVE_MS)).toEqual(idle);
        expect(assignAgents(idle, archived, [], 10 + IDLE_LEAVE_MS)).toEqual([]);
        const next = toOfficeSessions(rows.map((r) => ({ ...r, id: "next-" + r.id })));
        const reused = assignAgents(idle, next, [], 20);
        expect(reused.map((a) => a.id)).toEqual(workers.map((a) => a.id));
        expect(reused.map((a) => a.sessionId)).toEqual(next.map((s) => s.id));
    });

    it("restores one slot from recent idle history per harness when no pool was saved", () => {
        const history = toOfficeSessions([1, 2, 3].map((quietSince) => ({ ...row, id: String(quietSince), status: "offline", archived: true, quietSince })));
        const idle = assignAgents([], history, [], 5);
        expect(idle).toMatchObject([{ lastSessionId: "3", lastWorkedAt: 3 }]);
        expect(assignAgents(idle, history, [], 3 + IDLE_LEAVE_MS)).toEqual([]);
    });

    const archivedRow = (id: string, createdAt: number, quietSince: number, harness = "codex") =>
        ({ ...row, id, createdAt, quietSince, harness, archived: true, status: "offline" as const });

    it("seeds each harness from its archived peak and expires each slot independently", () => {
        const history = toOfficeSessions([
            archivedRow("early", 12, 13),
            archivedRow("a", 14, 17), archivedRow("b", 15, 19), archivedRow("c", 16, 18),
            archivedRow("d", 14, 17, "claude"), archivedRow("e", 17, 18, "claude"),
            archivedRow("old", -10, 0, "agy"),
            { ...archivedRow("chat", 14, 19), chat: true },
        ]);
        const idle = assignAgents(parseAgents(null), history, seats, IDLE_LEAVE_MS);
        expect(idle.map((a) => [a.harness, a.lastWorkedAt])).toEqual([
            ["claude", 18], ["claude", 17], ["codex", 19], ["codex", 18], ["codex", 17],
        ]);
        expect(idle.every((a) => a.sessionId === null)).toBe(true);
        expect(assignAgents(idle, history, seats, IDLE_LEAVE_MS)).toEqual(idle);
        expect(assignAgents(idle, history, seats, IDLE_LEAVE_MS + 17).map((a) => a.lastWorkedAt)).toEqual([18, 19, 18]);
        expect(assignAgents([], history, seats, IDLE_LEAVE_MS + 20)).toEqual([]);
    });

    it("excludes chat history even when chats are visible alongside sessions", () => {
        const chats = toOfficeSessions([{ ...archivedRow("chat", 1, 2), chat: true }], true);
        expect(chats).toHaveLength(1);
        expect(assignAgents([], chats, seats, 3)).toEqual([]);
    });

    it("fills only missing slots when archive history arrives after a live assignment", () => {
        const live = { ...sess("live", "codex"), createdAt: 1 };
        const history = toOfficeSessions([archivedRow("a", 2, 8), archivedRow("b", 3, 7)]);
        const initial = assignAgents([], [live, history[1]!], seats, 10);
        const next = assignAgents(initial, [live, ...history], seats, 10);
        expect(next.slice(0, 2)).toEqual(initial);
        expect(next[2]).toMatchObject({ sessionId: null, lastSessionId: "a", lastWorkedAt: 8 });
        expect(assignAgents(next, [live, ...history], seats, 10)).toEqual(next);
    });

    it("uses the last time each concurrency level was reached across separate bursts", () => {
        const history = toOfficeSessions([
            archivedRow("a", 1, 5), archivedRow("b", 2, 6), archivedRow("c", 3, 7),
            archivedRow("d", 8, 10), archivedRow("e", 9, 11), archivedRow("f", 12, 13),
        ]);
        expect(assignAgents([], history, [], 15).map((a) => a.lastWorkedAt)).toEqual([13, 10, 5]);
    });

    it("seats project sessions at their project's desks", () => {
        const a = assignAgents([], [sess("a", "claude", true, "proj")], seats, 0);
        expect(a[0]!.seatId).toBe("p1");
    });

    it("leaves agents without a desk standing (no seat) when desks run out", () => {
        const a = assignAgents([], [sess("a", "claude"), sess("b", "claude"), sess("c", "claude")], seats, 0);
        expect(a.map((x) => x.seatId ?? "none").sort()).toEqual(["d1", "d2", "none"]);
    });

    it("never moves a seated agent when a new session comes in", () => {
        const many = [seat("d1", "desk"), seat("d2", "desk"), seat("d3", "desk"), seat("d4", "desk")];
        let office = assignAgents([], [sess("a", "claude")], many, 0);
        const ids = ["a", "b", "c", "d"];
        for (let i = 2; i <= ids.length; i++) {
            const next = assignAgents(office, ids.slice(0, i).map((id) => sess(id, "claude")), many, i);
            for (const before of office) expect(next.find((x) => x.id === before.id)!.seatId).toBe(before.seatId);
            office = next;
        }
        expect(office.map((x) => x.seatId).sort()).toEqual(["d1", "d2", "d3", "d4"]);
    });

    it("spreads sessions over the free desks at random, the same way every time", () => {
        const ten = Array.from({ length: 10 }, (_, i) => seat(`d${i}`, "desk"));
        const picks = Array.from({ length: 20 }, (_, i) => assignAgents([], [sess(`s${i}`, "claude")], ten, 0)[0]!.seatId);
        expect(new Set(picks).size).toBeGreaterThan(3);
        expect(assignAgents([], [sess("s3", "claude")], ten, 0)[0]!.seatId).toBe(picks[3]);
    });

    describe("VIP desks", () => {
        const vip = (id: string, project: string | null = null): Seat => ({ ...seat(id, "desk", project), vip: true });
        const pin = (id: string, project: string | null = null) => ({ ...sess(id, "claude", true, project), pinned: true });
        const seatOf = (agents: ReturnType<typeof assignAgents>, id: string) => agents.find((a) => a.sessionId === id)?.seatId;

        it("go to pinned sessions first, whatever the order they come in", () => {
            for (const id of ["a", "z"]) expect(seatOf(assignAgents([], [sess("m", "claude"), pin(id), sess("n", "claude")], [...desks, vip("v")], 0), id)).toBe("v");
        });

        it("are claimed from an ordinary desk or an unpinned sitter, who gets another desk", () => {
            const before = assignAgents([], [sess("a", "claude"), sess("b", "claude")], [seat("d1", "desk"), vip("v")], 0);
            const guest = before.find((x) => x.seatId === "v")!.sessionId!;
            const other = guest === "a" ? "b" : "a";
            const after = assignAgents(before, [sess(guest, "claude"), pin(other)], [seat("d1", "desk"), vip("v")], 1);
            expect([seatOf(after, other), seatOf(after, guest)]).toEqual(["v", "d1"]);
        });

        it("stay with the pinned session that has one; the next pinned one takes an ordinary desk", () => {
            const room = [seat("d1", "desk"), vip("v")];
            const first = assignAgents([], [pin("b")], room, 0);
            const both = assignAgents(first, [pin("a"), pin("b")], room, 1);
            expect([seatOf(both, "b"), seatOf(both, "a")]).toEqual(["v", "d1"]);
            expect(assignAgents(both, [pin("a"), pin("b")], room, 2).map((x) => x.seatId)).toEqual(both.map((x) => x.seatId));
        });

        it("draw a pinned session away from its project's desks, but never to another project's VIP desk", () => {
            expect(seatOf(assignAgents([], [pin("a", "proj")], [...desks, vip("v")], 0), "a")).toBe("v");
            expect(seatOf(assignAgents([], [pin("a", "proj")], [...desks, vip("v", "other")], 0), "a")).toBe("p1");
        });

        it("are the last ones unpinned sessions sit at", () => {
            const room = [vip("v"), seat("d1", "desk")];
            const one = assignAgents([], [sess("a", "claude")], room, 0);
            expect(seatOf(one, "a")).toBe("d1");
            expect(seatOf(assignAgents(one, [sess("a", "claude"), sess("b", "claude")], room, 1), "b")).toBe("v");
        });
    });

    describe("looks", () => {
        const open = (id: string, look?: string): OfficeSession => ({ ...sess(id, "opencode"), ...(look ? { look } : {}) });

        it("follow the model of the session, also when it switches", () => {
            const whale = assignAgents([], [open("a", "deepseek")], seats, 0);
            expect(whale.map((x) => [x.id, x.harness, x.look])).toEqual([["opencode-1", "opencode", "deepseek"]]);
            const plain = assignAgents(whale, [open("a")], seats, 1);
            expect(plain.map((x) => [x.id, lookOf(x)])).toEqual([["opencode-1", "opencode"]]);
            expect(plain[0]!.seatId).toBe(whale[0]!.seatId);
            expect(lookOf(assignAgents(plain, [open("a", "deepseek")], seats, 2)[0]!)).toBe("deepseek");
        });

        it("stay on while resting and change when the same worker takes a different model", () => {
            const rest = assignAgents(assignAgents([], [open("a", "deepseek")], seats, 0), [], seats, 1);
            expect(rest[0]!.look).toBe("deepseek");
            expect(assignAgents(rest, [open("b", "deepseek")], seats, 2).map((x) => x.id)).toEqual(["opencode-1"]);
            expect(assignAgents(rest, [open("b")], seats, 2).map((x) => [x.id, x.sessionId, lookOf(x)])).toEqual([["opencode-1", "b", "opencode"]]);
        });

        it("are saved with the office", () => {
            const whale = assignAgents([], [open("a", "deepseek")], seats, 0);
            expect(parseAgents(JSON.stringify(whale))).toEqual(whale);
        });
    });

    it("parses stored agents and drops junk", () => {
        expect(parseAgents("nope")).toEqual([]);
        expect(parseAgents(JSON.stringify([{ id: "claude-1", harness: "claude", sessionId: null, seatId: null, lastWorkedAt: 5 }, { id: 3 }]))).toHaveLength(1);
    });
});

describe("toOfficeSessions", () => {
    it("carries the pin along", () => {
        const row = { id: "a", status: "online" as const, harness: "claude", project: null, title: "A", archived: false };
        expect(toOfficeSessions([{ ...row, pinned: true }, { ...row, pinned: false }]).map((s) => Boolean(s.pinned))).toEqual([true, false]);
    });

    it("carries a look along only when it is not the harness's own", () => {
        const row = { id: "a", status: "online" as const, harness: "opencode", project: null, title: "A", archived: false };
        expect(toOfficeSessions([{ ...row, look: "deepseek" }, { ...row, look: "opencode" }, { ...row, harness: null, look: "other" }]).map((s) => s.look)).toEqual(["deepseek", undefined, undefined]);
    });

    it("leaves chats out of the office", () => {
        const row = { id: "a", status: "working" as const, harness: "claude", project: null, title: "A", archived: false };
        expect(toOfficeSessions([{ ...row, chat: true }, { ...row, id: "b", chat: false }, { ...row, id: "c" }]).map((s) => s.id)).toEqual(["b", "c"]);
    });

    it("carries along since when a session is quiet, if known", () => {
        const row = { id: "a", status: "online" as const, harness: "claude", project: null, title: "A", archived: false };
        expect(toOfficeSessions([{ ...row, quietSince: 7 }, row]).map((s) => s.quietSince)).toEqual([7, undefined]);
    });

    it("ignores archive status and requests desks for all non-offline sessions", () => {
        const rows = [
            { id: "a", status: "working" as const, harness: "claude", project: null, title: "A", archived: false },
            { id: "b", status: "needs-you" as const, harness: null, project: null, title: "B", archived: false },
            { id: "c", status: "online" as const, harness: "codex", project: null, title: "C", archived: false },
            { id: "d", status: "working" as const, harness: "codex", project: null, title: "D", archived: true },
        ];
        const off = { id: "e", status: "offline" as const, harness: "claude", project: null, title: "E", archived: false };
        expect(toOfficeSessions([...rows, off]).map((s) => [s.id, s.harness, s.busy, s.working, s.needsYou])).toEqual([
            ["a", "claude", true, true, false],
            ["b", "other", true, false, true],
            ["c", "codex", true, false, false],
            ["d", "codex", true, true, false],
            ["e", "claude", false, false, false],
        ]);
    });
});

describe("bubbleOf", () => {
    const a = { id: "claude-1", harness: "claude", sessionId: "a", lastSessionId: "a", seatId: "d1", lastWorkedAt: 0 };
    const s = sess("a", "claude");
    it("speaks up only when needed, and shows the title on hover", () => {
        expect(bubbleOf(a, s, false)).toBeNull();
        expect(bubbleOf(a, s, true)).toBe("title");
        expect(bubbleOf(a, { ...s, needsYou: true }, false)).toBe("alert");
        expect(bubbleOf({ ...a, seatId: null }, s, false)).toBe("nodesk");
        expect(bubbleOf({ ...a, sessionId: null }, undefined, true)).toBeNull();
        // resting (even standing, no seat): only the hover title, never "no desk"
        expect(bubbleOf({ ...a, sessionId: null, seatId: null }, s, false)).toBeNull();
        expect(bubbleOf({ ...a, sessionId: null, seatId: null }, s, true)).toBe("title");
    });
});
