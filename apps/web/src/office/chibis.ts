import geminiClassic from "chibi-agents/sprites/gemini-classic";
import { modelFamily, shinyFamily, type WaifuFamily } from "./waifuModel";
import { waifuSprite } from "./waifuSpriteModel";
import { deepseek } from "./deepseekModel";

// The harness chibis. They look like each harness's own mascot and are the same in every office style
// (they never read style tokens). Pixel maps: one string per row, one char per pixel, "." = clear.

export type Pose = "idle" | "work" | "sleep" | "walk";
export type PixelMap = readonly string[];
/** A color, or a function of the pixel position (for gradients). */
export type Ink = string | ((x: number, y: number, w: number, h: number) => string);
/** Which way a walking agent is headed on screen. */
export type Facing = "left" | "right" | "up" | "down";
type Spot = readonly [x: number, y: number];
/** Where things are worn. Rows count down from the top of the head, so they follow it when a walk bobs. */
export type Head = {
    /** The middle of the crown. */
    top: Spot;
    /** Where something grows, if not in the middle. */
    tuft?: Spot;
    /** The outer foot of a left and a right ear. */
    ears: readonly [Spot, Spot];
    /** Where a bow or a clip is pinned. */
    pin: Spot;
    /** The middle of each eye that shows. Unknown on a pack's own art. */
    eyes?: { x: readonly number[]; y: number };
};
/** `facing` only matters to chibis that are drawn from more than the front. */
export type Chibi = {
    palette: Record<string, Ink>;
    frame: (pose: Pose, step: number, facing?: Facing) => PixelMap;
    /** Optional double-resolution art for the same frame. */
    detail?: (pose: Pose, step: number, facing?: Facing) => PixelMap;
    /** Milliseconds per walk step, when it differs from the room's own tick. */
    walkMs?: number;
    /** How many rows down the face ends: a blanket covers it from there. */
    chin: number;
    /** Rows of a work frame that are over the head, not part of it: hats sit below them. */
    above?: number;
    /** `side` is headed right, for the chibis that turn when they walk. The others always show their front. */
    head: { front: Head; side?: Head };
    /** Dark or busy around the eyes, where glasses need a bright rim to show. */
    brightRims?: boolean;
};

/** Replaces rows of a map (row index -> new row). */
const edit = (map: PixelMap, rows: Record<number, string>): PixelMap => map.map((row, i) => rows[i] ?? row);

// --- Claude Code: the orange block, pixel eyes, stub arms, four little legs (no outline, like the original)
const CLAUDE: PixelMap = [
    "................",
    "...oooooooooo...",
    "...oooooooooo...",
    "...ooxooooxoo...",
    "...ooxooooxoo...",
    ".oooooooooooooo.",
    ".oooooooooooooo.",
    "...oooooooooo...",
    "...OOOOOOOOOO...",
    "...O.O....O.O...",
    "...O.O....O.O...",
];
const claude: Chibi = {
    head: { front: { top: [7, 0], ears: [[3, 0], [12, 0]], pin: [11, 0], eyes: { x: [4, 11], y: 3 } } },
    chin: 6,
    palette: { o: "#d97757", O: "#bf6343", x: "#2b1a14" },
    frame(pose, step) {
        if (pose === "sleep") return edit(CLAUDE, { 3: "...oooooooooo...", 4: "...oxxooooxxo..." });
        if (pose === "work" && step % 2) return edit(CLAUDE, { 5: "...oooooooooo...", 6: ".oooooooooooooo.", 7: ".oooooooooooooo." });
        if (pose === "walk" && step % 2) return edit(CLAUDE, { 9: "...O.O....O.O...", 10: ".....O....O....." });
        if (pose === "walk") return edit(CLAUDE, { 10: "...O......O....." });
        if (pose === "idle" && step % 8 === 7) return edit(CLAUDE, { 3: "...oooooooooo...", 4: "...ooxooooxoo..." }); // blink
        return CLAUDE;
    },
};

// --- Codex: fluffy blue cloud head, dark screen face with a cyan ">_", ">-" on the chest
const CODEX: PixelMap = [
    "....DDD..DDD....",
    "..DDbbbDDbbbDD..",
    ".DbbBBBbbBBBBbD.",
    "DbBBBBBBBBBBBBBD",
    "DBBKKKKKKKKKKBBD",
    "DBKKKKKKKKKKKKBD",
    "DBKKcKKKKKKKKKBD",
    "DBKKKcKKKKKKKKBD",
    "DBKKcKKKKcccKKBD",
    "DBKKKKKKKKKKKKBD",
    "DBBKKKKKKKKKKBBD",
    ".DBBBBBBBBBBBBD.",
    "..DDBBBBBBBBDD..",
    ".DBDBBBBBBBBDBD.",
    ".DBDBsBssBBBDBD.",
    "..DDBBBBBBBBDD..",
    "...DBBDDDDBBD...",
    "...DDD....DDD...",
];
const codexFace = (rows: [string, string, string]) => ({ 6: rows[0], 7: rows[1], 8: rows[2] });

// Its walk: 4 steps (stride, pass, other stride, other pass). Strides stand as tall as the idle frame under an empty
// row; in the passes the body rises into that row over a straight leg while the other foot is off the floor.
const CODEX_BACK = edit(CODEX, {
    4: "DBBBBBBBBBBBBBBD",
    5: "DBBBBBBBBBBBBBfD",
    6: "DbBBBBBBBBBBBBfD",
    7: "DbBBBBBBBBBBBBfD",
    8: "DBBBBBBBBBBBBffD",
    9: "DBBBBBBBBBBBBffD",
    10: "DBBBBBBBBBBBfffD",
    11: ".DBfffffffffffD.",
});
const CODEX_SIDE = edit(CODEX, {
    4: "DBBBBBKKKKKKKKBD",
    5: "DBBBBKKKKKKKKKKD",
    6: "DBBBBKKcKKKKKKKD",
    7: "DBBBBKKKcKKKKKKD",
    8: "DBBBBKKcKKcccKKD",
    9: "DBBBBKKKKKKKKKKD",
    10: "DBBBBBKKKKKKKKBD",
});
type Stride = { torso: PixelMap; legs: PixelMap };
const RIGHT_ARM_OUT: PixelMap = ["DBBDBBBBBBBBDBD.", ".DDDBsBssBBBDBD.", "..DDBBBBBBBBDBD."];
const LEFT_ARM_OUT: PixelMap = [".DBDBBBBBBBBDBBD", ".DBDBsBssBBBDDD.", ".DBDBBBBBBBBDD.."];
const CODEX_FRONT_WALK: readonly Stride[] = [
    { torso: RIGHT_ARM_OUT, legs: ["...DBBDDDDBBDD..", "...DDD....DD...."] },
    { torso: RIGHT_ARM_OUT, legs: ["...DBBDDDDBBDD..", "...DBBD...DD....", "....DD.........."] },
    { torso: LEFT_ARM_OUT, legs: ["..DDBBDDDDBBD...", "....DD....DDD..."] },
    { torso: LEFT_ARM_OUT, legs: ["..DDBBDDDDBBD...", "....DD...DBBD...", "..........DD...."] },
];
/** Headed right; the far leg is a shade darker. Plushie feet: short, round and never wider than the body above them. */
const ARM_DOWN: PixelMap = ["...DBBDbbDBBD...", "...DBBDbbDBBD...", "...DDBBDDBBDD..."];
const CODEX_SIDE_WALK: readonly Stride[] = [
    { torso: ["...DBDbbDBBBD...", "...DDbbDBBBBD...", "...DDDDBBBBDD..."], legs: ["...DffD..DBBD...", "....DD....DDD..."] },
    { torso: ARM_DOWN, legs: ["....DffDBBD.....", ".....DDDBBD.....", "........DD......"] },
    { torso: ["...DBBBDbbDBD...", "...DBBBBDbbDD...", "...DDBBBBDDDD..."], legs: ["...DBBD..DffD...", "....DD....DDD..."] },
    { torso: ARM_DOWN, legs: ["....DBBDffD.....", ".....DDDffD.....", "........DD......"] },
];
function codexWalk(step: number, facing: Facing): PixelMap {
    const side = facing === "left" || facing === "right";
    const { torso, legs } = (side ? CODEX_SIDE_WALK : CODEX_FRONT_WALK)[step % 4]!;
    const head = (side ? CODEX_SIDE : facing === "up" ? CODEX_BACK : CODEX).slice(0, 13);
    // no ">-" on its back
    const body = facing === "up" ? torso.map((row) => row.replaceAll("s", "B")) : torso;
    const frame = [...(legs.length === 2 ? ["................"] : []), ...head, ...body, ...legs];
    return facing === "left" ? frame.map((row) => [...row].reverse().join("")) : frame;
}
const codex: Chibi = {
    head: {
        front: { top: [7, 1], ears: [[1, 2], [14, 2]], pin: [12, 1], eyes: { x: [4, 11], y: 7 } },
        side: { top: [7, 1], ears: [[1, 2], [14, 2]], pin: [4, 1], eyes: { x: [7, 11], y: 7 } },
    },
    brightRims: true,
    chin: 11,
    // four steps in the time the others take for two
    walkMs: 125,
    palette: { D: "#1f2f8f", b: "#6f8cff", B: "#4563e6", f: "#3148b8", K: "#151a3a", c: "#62e6f5", s: "#9fb3ff" },
    frame(pose, step, facing = "down") {
        if (pose === "sleep") return edit(CODEX, codexFace(["DBKKKKKKKKKKKKBD", "DBKKccKKKKccKKBD", "DBKKKKKKKKKKKKBD"]));
        if (pose === "work") {
            if (facing === "up") {
                const back = CODEX_BACK.map((row) => row.replaceAll("s", "B"));
                return step % 2 ? edit(back, { 13: ".DBDBBBBBBBBDBD.", 14: "DBBDBBBBBBBBDBBD" }) : back;
            }
            const face = edit(CODEX, codexFace(["DBKKKcKKKKcKKKBD", "DBKKKcKKKKcKKKBD", "DBKKKcKKKKcKKKBD"]));
            return step % 2 ? edit(face, { 13: ".DBDBBBBBBBBDBD.", 14: "DBBDBsBssBBBDBBD" }) : face;
        }
        if (pose === "walk") return codexWalk(step, facing);
        if (!facing || facing === "down") return CODEX;
        if (facing === "up") return CODEX_BACK.map((row) => row.replaceAll("s", "B"));
        if (facing === "right") return CODEX_SIDE;
        return CODEX_SIDE.map((row) => [...row].reverse().join(""));
    },
};

// --- Antigravity: the chrome orb, chibi-agents' gemini-classic, drawn from every side
const ORB: Readonly<Record<string, PixelMap>> = geminiClassic.frames;
const orb = (name: string): PixelMap => ORB[name]!;
/** Its own sleep frame sits a row lower: lift it to the idle head and keep the idle feet, so the blanket finds the chin. */
const ORB_SLEEP: PixelMap = [...orb("sleep").slice(1, 13), ...orb("idle").slice(12)];
/** Typing, with a hop and a wave in between. */
const ORB_WORK = ["work", "work2", "work", "work3"] as const;
const agy: Chibi = {
    // getHeadAnchor("gemini-classic"), kept here so the build does not pull in the whole catalog (see chibis.test.ts)
    head: {
        front: { top: [7, 1], ears: [[2, 3], [13, 3]], pin: [10, 2], eyes: { x: [5, 10], y: 2 } },
        side: { top: [7, 1], ears: [[2, 3], [13, 3]], pin: [10, 2], eyes: { x: [7, 12], y: 2 } },
    },
    chin: 12,
    palette: geminiClassic.palette,
    frame(pose, step, facing = "down") {
        if (pose === "sleep") return ORB_SLEEP;
        if (pose === "walk") return orb(`walk_${facing}${step % 2 ? "2" : ""}`);
        if (pose === "work") return orb(facing === "up" ? "idle_up" : ORB_WORK[step % 4]!);
        const blink = step % 8 === 7 && facing !== "up" ? "2" : "";
        return orb(facing === "down" ? `idle${blink}` : `idle_${facing}${blink}`);
    },
};

// --- Grok: a black ball with two white eyes up to the right
const GROK: PixelMap = [
    "....ggggg.....",
    "..gkkkkkkkg...",
    ".gkkkkkkkkkg..",
    ".gkkkkkkwkkwg.",
    "gkkkkkkkwkkwkg",
    "gkkkkkkwkkwkkg",
    "gkkkkkkkkkkkkg",
    "gkkkkkkkkkkkkg",
    "gkkkkkkkkkkkkg",
    ".gkkkkkkkkkkg.",
    ".gkkkkkkkkkkg.",
    "..gkkkkkkkkg..",
    "....gggggg....",
];
const grok: Chibi = {
    head: { front: { top: [6, 0], ears: [[2, 1], [10, 1]], pin: [3, 1], eyes: { x: [7, 11], y: 4 } } },
    brightRims: true,
    chin: 8,
    palette: { k: "#0d0d10", g: "#3b3b46", w: "#ffffff" },
    frame(pose, step) {
        if (pose === "sleep") return edit(GROK, { 3: ".gkkkkkkkkkkg.", 4: "gkkkkkkkkkkkkg", 5: "gkkkkkkwwkwwkg" });
        if (pose === "walk" && step % 2) return ["..............", ...GROK.slice(0, -1)];
        return GROK;
    },
};

// --- Copilot: a soft tilted pebble, pearly lavender on top fading to aqua, black oval eyes with brows, a small smile
const COPILOT: PixelMap = [
    "....oooooo....",
    "..ooFFFFFFoo..",
    ".oFFFFFFFFFFo.",
    ".oFFFFFFFFkFFo",
    "oFFkFFFFFFFFFo",
    "oFFFwkFFFwkFFo",
    "oFFFkkFFFkkFFo",
    "oFFFFFFFFkkFFo",
    "oFFFFkkkkFFFFo",
    "oFFFFFkkFFFFFo",
    ".oFFFFFFFFFFFo",
    "..oFFFFFFFFFo.",
    "...ooooooooo..",
];
function pearl(_x: number, y: number, _w: number, h: number): string {
    const v = y / h;
    return v < 0.3 ? "#f6f2ff" : v < 0.55 ? "#e4ddff" : v < 0.75 ? "#c4e8f8" : "#93dfee";
}
const copilot: Chibi = {
    head: { front: { top: [6, 0], ears: [[2, 1], [11, 1]], pin: [11, 1], eyes: { x: [4, 10], y: 6 } } },
    brightRims: true,
    chin: 10,
    palette: { o: "#9aa6d6", F: pearl, k: "#1b1a2c", w: "#ffffff" },
    frame(pose, step) {
        if (pose === "sleep") return edit(COPILOT, { 5: "oFFFFFFFFFFFFo", 6: "oFFFkkFFFkkFFo", 7: "oFFFFFFFFFFFFo", 8: "oFFFFFkkFFFFFo", 9: "oFFFFFFFFFFFFo" });
        if (pose === "walk" && step % 2) return ["..............", ...COPILOT.slice(0, -1)];
        if (pose === "idle" && step % 8 === 7) return edit(COPILOT, { 5: "oFFFFFFFFFFFFo", 6: "oFFFkkFFFkkFFo" }); // blink
        return COPILOT;
    },
};

// --- Qwen Code: a sleepy capybara in a white Qwen tee; at work it wears the purple "coder" headband
const QWEN: PixelMap = [
    "..oo........oo..",
    ".oBooooooooooBo.",
    ".obbbbbbbbbbbbo.",
    ".obbbbbbbbbbbbo.",
    ".obbbbbbbbbbbbo.",
    ".obbeebbbbeebbo.",
    ".obbbbbbbbbbbbo.",
    ".obbbmmmmmmbbbo.",
    ".obbmmmnnmmmbbo.",
    ".obbmmmmmmmmbbo.",
    "..obbmmmmmmbbo..",
    ".owwwwwwwwwwwwo.",
    "obwwwwwpwwwwwwbo",
    ".owwwwwwwwwwwwo.",
    "..oBBo....oBBo..",
];
const qwen: Chibi = {
    head: { front: { top: [7, 1], ears: [[1, 1], [14, 1]], pin: [12, 1], eyes: { x: [4, 11], y: 5 } } },
    chin: 10,
    palette: { o: "#4a3221", b: "#a87a52", B: "#8a6040", m: "#d1ab82", n: "#3a2618", e: "#2a1a10", w: "#ffffff", p: "#5b3fd1", P: "#8f7bf0" },
    frame(pose, step) {
        if (pose === "sleep") return edit(QWEN, { 5: ".obbbbbbbbbbbbo.", 6: ".obeebbbbbbeebo." });
        if (pose === "work") {
            const band = edit(QWEN, { 3: ".oppppPPPPppppo.", 4: ".obbbbbbbbbbbbo." });
            return step % 2 ? edit(band, { 12: ".bwwwwwpwwwwwwb.", 13: "obwwwwwwwwwwwwbo" }) : band;
        }
        if (pose === "walk" && step % 2) return edit(QWEN, { 14: "..oBBo.....oBBo." });
        if (pose === "walk") return edit(QWEN, { 14: "...oBBo....oBBo." });
        return QWEN;
    },
};

// --- a four-step walk for a body in one piece: strides stand on both feet under an empty row, in the passes the body
// rises into that row over a straight leg while the other foot is off the floor (the same bob as Codex)
type Sides = { front: PixelMap; back: PixelMap; /** Headed right. */ side: PixelMap };
type Legs = { front: readonly PixelMap[]; side: readonly PixelMap[] };
const mirror = (map: PixelMap): PixelMap => map.map((row) => [...row].reverse().join(""));
function fourStep(body: Sides, legs: Legs, step: number, facing: Facing): PixelMap {
    const along = facing === "left" || facing === "right";
    const under = (along ? legs.side : legs.front)[step % 4]!;
    const upper = along ? body.side : facing === "up" ? body.back : body.front;
    const frame = [...(under.length === 2 ? ["................"] : []), ...upper, ...under];
    return facing === "left" ? mirror(frame) : frame;
}

// --- OpenCode: its nested square as a little terminal, silver case around a dark screen with the lower half lit up
const OPENCODE_BODY: PixelMap = [
    "..kkkkkkkkkkkk..",
    ".khhhhhhhhhhhsk.",
    ".khssssssssssgk.",
    ".khsKKKKKKKKsgk.",
    ".khsKwwKKwwKsgk.",
    ".khsKeeKKeeKsgk.",
    ".khsKeeKKeeKsgk.",
    ".khsKKKKKKKKsgk.",
    ".khsiiiiiiiisgk.",
    "kkhsiiiiiiiisgkk",
    "kshsiiiiiiiisggk",
    "kkhssssssssssgkk",
    ".ksggggggggggGk.",
    "..kkkkkkkkkkkk..",
];
const OPENCODE_FEET: PixelMap = ["...ksgk..ksgk...", "...kkkk..kkkk..."];
const OPENCODE = [...OPENCODE_BODY, ...OPENCODE_FEET];
const OPENCODE_SIDES: Sides = {
    front: OPENCODE_BODY,
    // the mark once more, small, on the back of the case
    back: edit(OPENCODE_BODY, {
        3: ".khssssssssssgk.",
        4: ".khsskkkkkkssgk.",
        5: ".khsskggggkssgk.",
        6: ".khsskgkkgkssgk.",
        7: ".khsskgiigkssgk.",
        8: ".khsskggggkssgk.",
        9: "kkhsskkkkkkssgkk",
        10: "kshssssssssssggk",
    }),
    side: edit(OPENCODE_BODY, {
        3: ".kggssKKKKKKKKk.",
        4: ".kggssKKwwKwwKk.",
        5: ".kggssKKeeKeeKk.",
        6: ".kggssKKeeKeeKk.",
        7: ".kggssKKKKKKKKk.",
        8: ".kggssiiiiiiiik.",
        9: ".kggsskkkiiiiik.",
        10: ".kggsskhskiiiik.",
        11: ".kggsskkksssssk.",
    }),
};
const OPENCODE_LEGS: Legs = {
    front: [
        ["...ksgk..ksgk...", "...kkkk...kk...."],
        ["...ksgk...kk....", "...ksgk.........", "....kk.........."],
        ["...ksgk..ksgk...", "....kk...kkkk..."],
        ["....kk...ksgk...", ".........ksgk...", "..........kk...."],
    ],
    side: [
        ["..kGGk....ksgk..", "...kk.....kkkk.."],
        ["....kGGkksgk....", ".....kkkksgk....", ".........kk....."],
        ["..ksgk....kGGk..", "..kkkk.....kk..."],
        ["....ksgkkGGk....", ".....kkkkGGk....", ".........kk....."],
    ],
};
const opencode: Chibi = {
    head: {
        front: { top: [7, 0], ears: [[2, 0], [13, 0]], pin: [12, 0], eyes: { x: [5, 10], y: 5 } },
        side: { top: [7, 0], ears: [[2, 0], [13, 0]], pin: [4, 0], eyes: { x: [8, 12], y: 5 } },
    },
    brightRims: true,
    chin: 8,
    walkMs: 125,
    palette: { k: "#24262d", h: "#f1f4f5", s: "#c9d0d4", g: "#98a2a9", G: "#737d85", K: "#14161b", i: "#4b545d", w: "#ffffff", e: "#7df3c4", E: "#3fae88" },
    frame(pose, step, facing = "down") {
        if (pose === "walk") return fourStep(OPENCODE_SIDES, OPENCODE_LEGS, step, facing);
        if (pose === "sleep") return edit(OPENCODE, { 4: ".khsKKKKKKKKsgk.", 5: ".khsKKKKKKKKsgk.", 6: ".khsKEEKKEEKsgk." });
        if (pose === "work") {
            // a line of code runs along the lower half while the hands go up and down
            const code = [".khsieiiiiiisgk.", ".khsieeeiiiisgk.", ".khsieeeeiiisgk.", ".khsieeeeeeisgk."][step % 4]!;
            const typing = edit(OPENCODE, { 9: code.replace(/^./, "k").replace(/.$/, "k") });
            return step % 2 ? edit(typing, { 8: "kkhsiiiiiiiisgkk", 9: code.replace(/^../, "ks").replace(/..$/, "gk"), 10: "kkhsiiiiiiiisgkk", 11: ".khssssssssssgk." }) : typing;
        }
        if (pose === "idle") {
            if (facing === "up") return [...OPENCODE_SIDES.back, ...OPENCODE_FEET];
            if (facing === "right") return [...OPENCODE_SIDES.side, ...OPENCODE_FEET];
            if (facing === "left") return mirror([...OPENCODE_SIDES.side, ...OPENCODE_FEET]);
            if (step % 8 === 7) return edit(OPENCODE, { 4: ".khsKKKKKKKKsgk.", 6: ".khsKKKKKKKKsgk." }); // blink
        }
        return OPENCODE;
    },
};

// --- any other harness until it gets its own: a soft gray blob with dot eyes
const BLOB: PixelMap = [
    "...kkkkkkkk...",
    "..kwwwwwwwwk..",
    ".kwwwwwwwwwwk.",
    ".kwwkwwwwkwwk.",
    ".kwwkwwwwkwwk.",
    ".kwwwwwwwwwwk.",
    ".kwwwwwwwwwwk.",
    "..kwwwwwwwwk..",
    "...kkkkkkkk...",
];
const blob: Chibi = {
    head: { front: { top: [6, 0], ears: [[3, 0], [10, 0]], pin: [10, 0], eyes: { x: [3, 10], y: 3 } } },
    chin: 6,
    palette: { k: "#6b6378", w: "#e9e4ef" },
    frame(pose) {
        return pose === "sleep" ? edit(BLOB, { 3: ".kwwwwwwwwwwk.", 4: ".kwkkwwwwkkwk." }) : BLOB;
    },
};

// Gemini and Antigravity are both Google's: they share the chrome orb
const CHIBIS: Record<string, Chibi> = { claude, codex, agy, gemini: agy, grok, copilot, qwen, opencode, gpt: codex };

export const WAIFU_SPRITES: Record<WaifuFamily, Chibi> = {
    deepseek,
    codex: waifuSprite("gpt"),
    gemini: waifuSprite("gemini"),
    glm: waifuSprite("glm"),
    claude: waifuSprite("claude"),
    qwen: waifuSprite("qwen"),
    grok: waifuSprite("grok"),
    meta: waifuSprite("meta"),
    kimi: waifuSprite("kimi"),
    minimax: waifuSprite("minimax"),
};

/** Chibi for a mascot id: a harness (the AgentMark ids: claude, codex, agy, ...) or a model's; unknown ones get the blob. */
export function chibiFor(id: string): Chibi {
    if (id.startsWith("waifu:")) return WAIFU_SPRITES[id === "waifu:gpt" ? "codex" : id.slice(6) as WaifuFamily] ?? blob;
    const family = modelFamily(id);
    if (family && !shinyFamily(family)) return WAIFU_SPRITES[family];
    return CHIBIS[id] ?? blob;
}

export function resolveChibiFlavor(harness: string | null, modelId: string | null | undefined): string {
    const id = harness ?? "other";
    const byModel = modelFamily(modelId ?? "");
    if (byModel && (!shinyFamily(byModel) || id === "opencode" || !Object.hasOwn(CHIBIS, id))) return byModel;
    return modelFamily(id) ?? id;
}
