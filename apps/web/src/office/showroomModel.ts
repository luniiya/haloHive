// The test room: one office with every piece of furniture, chair, harness and agent state in it, so a screenshot shows
// when a change breaks something elsewhere (`showroom/run.sh`). Its test fails when something new is not in it.

import type { Agent, OfficeSession } from "./agentsModel";
import type { AgentCallKind, MessageFlight } from "./messageFlightModel";
import type { ActivityKind, OfficeLive, ToolActivity } from "./officeLiveModel";
import { FLOOR_KITCHEN, FLOOR_REST, FLOOR_WORK, GLASS_WALL, isChairKind, isCounterFinish, seatsOf, WALL, type ChairKind, type CounterFinish, type Item, type ItemKind, type Layout, type Tile } from "./officeModel";

const COLS = 40;
const ROWS = 24;

function tileFor(c: number, r: number): Tile {
    if (r <= 1 || r === ROWS - 1 || c === 0 || c === COLS - 1) return WALL;
    if (c === 25 && r <= 12) return WALL; // desks | lounge
    if (r === 15 && c >= 3 && c <= 10) return GLASS_WALL;
    if (r === 15 && c >= 26 && c <= 35) return GLASS_WALL;
    if (c >= 26) return r >= 15 ? FLOOR_KITCHEN : FLOOR_REST;
    return r >= 16 ? FLOOR_REST : FLOOR_WORK;
}

/** [kind, col, row, chair, counter finish or rotation] */
const FURNITURE: readonly [ItemKind, number, number, (ChairKind | CounterFinish | number)?][] = [
    // the back wall
    ["window", 2, 0], ["painting", 5, 0], ["clock", 8, 0], ["board", 10, 0], ["elevator", 13, 0], ["door", 17, 0], ["window", 20, 0], ["window", 28, 0], ["painting", 33, 0],
    // every desk, every chair and one desk without
    ["desk", 2, 3, "swivel"], ["itDesk", 6, 3, "wooden"], ["studyDesk", 10, 3, "library"], ["researchDesk", 14, 3, "task"], ["commsDesk", 19, 3, "mesh"],
    ["analystDesk", 2, 7, "command"], ["securityDesk", 7, 7, "command"], ["tradingDesk", 12, 7, "racing"], ["videoDesk", 17, 7, "throne"], ["executiveDesk", 2, 11, "throne"], ["desk", 8, 11], ["ceo_desk", 20, 13, "throne"],
    ["shelf", 22, 0], ["bin", 23, 5], ["plant", 1, 2], ["tallPlant", 23, 10], ["printer", 14, 11], ["rack", 17, 11], ["partition", 20, 12], ["partition", 12, 11, 1],
    // lounge
    ["sofa", 27, 3, 0], ["sofa", 31, 3, 1], ["sofa", 34, 3, 2], ["sofa", 37, 3, 3], ["cushion", 28, 6], ["cushion", 29, 6], ["table", 31, 7], ["aquarium", 36, 7],
    ["tv", 27, 9], ["pingpong", 31, 10], ["treadmill", 35, 10], ["weights", 37, 12], ["arcade", 27, 12],
    // kitchen
    // one long run under the glass, then loose pieces: a lone counter, the cafe counter as an island, a two-deep island
    ["counter", 27, 16], ["counter", 28, 16], ["counter", 29, 16], ["snackTable", 30, 16], ["counter", 32, 16], ["counter", 33, 16], ["fridge", 34, 16], ["vending", 35, 16],
    ["espresso", 27, 16], ["coffee", 28, 16], ["boba", 29, 16], ["toaster", 32, 16], ["microwave", 33, 16],
    ["snackTable", 27, 19], ["counter", 30, 19, "oak"], ["counter", 31, 19, "oak"], ["pastries", 31, 19],
    ["counter", 33, 19, "slate"], ["counter", 34, 19, "slate"], ["counter", 33, 20, "slate"], ["counter", 34, 20, "slate"], ["mugs", 33, 20], ["counter", 37, 19], ["toaster", 37, 19],
    // lights and the seasonal spot
    ["lamp", 2, 17], ["lavaLamp", 5, 17], ["mushroomLamp", 8, 17], ["moonLamp", 11, 17], ["lantern", 14, 17], ["starLamp", 17, 17], ["centerpiece", 20, 17],
    ["plasma_orb", 2, 21], ["sunset_lamp", 7, 21], ["crystal_obelisk", 12, 21], ["neon_pillar", 17, 21], ["jellyfish_lamp", 22, 21],
];

/** [harness, the look its model gives it] */
const CREW: readonly (readonly [string, string?])[] = [["claude"], ["codex"], ["agy"], ["grok"], ["copilot"], ["qwen"], ["opencode"], ["opencode", "deepseek"], ["other"]];
const crew = (i: number): Pick<Agent, "harness" | "look"> => {
    const [harness, look] = CREW[i % CREW.length]!;
    return { harness, ...(look ? { look } : {}) };
};

export function showroomScene(): { layout: Layout; agents: Agent[]; sessions: OfficeSession[] } {
    const tiles: Tile[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) tiles.push(tileFor(c, r));
    const items: Item[] = FURNITURE.map(([kind, col, row, extra], i) => ({
        id: `${kind}-${i}`,
        kind,
        col,
        row,
        ...(isChairKind(extra) ? { chair: extra } : {}),
        ...(isCounterFinish(extra) ? { finish: extra } : {}),
        ...(typeof extra === "number" ? { rot: extra } : {}),
        ...(kind === "elevator" ? { entry: true } : {}),
    }));
    const layout: Layout = { cols: COLS, rows: ROWS, tiles, items };

    // one at every chair: typing, waiting for the owner, or asleep; plus a crowd with nothing to do
    const desks = seatsOf(layout).filter((s) => s.kind === "desk");
    const sessions: OfficeSession[] = desks.map((_, i) => ({ id: `s${i}`, ...crew(i), project: null, busy: true, working: i % 4 < 2, needsYou: i % 4 === 2, title: `Task ${i + 1}` }));
    const rest = seatsOf(layout).filter((s) => s.kind === "rest");
    const agent = (i: number, who: Pick<Agent, "harness" | "look">, sessionId: string | null, seatId: string | null): Agent => ({ id: `${who.harness}-${i}`, harness: who.harness, look: who.look, sessionId, lastSessionId: sessionId, seatId, lastWorkedAt: 1_000_000 + i });
    const agents = [
        ...desks.map((seat, i) => agent(i, sessions[i]!, sessions[i]!.id, seat.id)),
        ...Array.from({ length: 12 }, (_, i) => agent(100 + i, crew(i), null, rest[i]?.id ?? null)),
    ];
    return { layout, agents, sessions };
}

/** A new made-up message leaves this often (ms), on the wall clock. */
export const DEMO_FLIGHT_MS = 2400;
const DEMO_KINDS: readonly [AgentCallKind, string][] = [["message", "ping!"], ["inspect", "check"], ["message", "ping!"], ["spawn", "spawn!"]];
const DEMO_ACTIVITY: readonly ActivityKind[] = ["editing", "running", "reading", "web", "messaging", "spawning"];

/** The test room's made-up traffic at `now`: working agents take turns messaging another desk, every fourth time the door. */
export function showroomLive(sessions: readonly OfficeSession[], now: number): OfficeLive {
    const workers = sessions.filter((s) => s.working);
    const activity: Record<string, ToolActivity> = {};
    workers.forEach((s, i) => (activity[s.id] = { callId: s.id, kind: DEMO_ACTIVITY[i % DEMO_ACTIVITY.length]!, doneAt: null }));
    const slot = Math.floor(now / DEMO_FLIGHT_MS);
    const flights = workers.length < 2 ? [] : [slot - 1, slot].map((n): MessageFlight => {
        const [kind, label] = DEMO_KINDS[n % DEMO_KINDS.length]!;
        const from = n % workers.length;
        const to = (from + 1 + (n % (workers.length - 1))) % workers.length;
        return { key: `demo-${n}`, from: workers[from]!.id, to: kind === "spawn" ? null : workers[to]!.id, kind, label, at: n * DEMO_FLIGHT_MS };
    });
    return { flights, activity, spawning: {} };
}
