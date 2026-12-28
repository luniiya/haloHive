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
    /** Where something grows, if not in the middle: a whale has its blowhole there. */
    tuft?: Spot;
    /** The outer foot of a left and a right ear. */
    ears: readonly [Spot, Spot];
    /** Where a bow or a clip is pinned. */
    pin: Spot;
    /** The middle of each eye that shows. Unknown on a pack's own art. */
    eyes?: { x: readonly number[]; y: number };
};
/** `facing` only matters to a walk, and only to chibis that are drawn from more than the front. */
export type Chibi = {
    palette: Record<string, Ink>;
    frame: (pose: Pose, step: number, facing?: Facing) => PixelMap;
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
            const face = edit(CODEX, codexFace(["DBKKKcKKKKcKKKBD", "DBKKKcKKKKcKKKBD", "DBKKKcKKKKcKKKBD"]));
            return step % 2 ? edit(face, { 13: ".DBDBBBBBBBBDBD.", 14: "DBBDBsBssBBBDBBD" }) : face;
        }
        if (pose === "walk") return codexWalk(step, facing);
        return CODEX;
    },
};

// --- Antigravity: a rainbow drop, tip up-right, closed happy eyes and a wide smile
const AGY: PixelMap = [
    "............kk..",
    "..........kkFk..",
    "........kkFFFk..",
    "......kkFFFFFk..",
    "....kkFFFFFFFk..",
    "...kFFFFFFFFFFk.",
    "..kFFFkFFFkFFFk.",
    "..kFFkFkFkFkFFk.",
    ".kFFFFFFFFFFFFk.",
    ".kFFkFFFFFFFkFk.",
    ".kFFFkkkkkkkFFk.",
    ".kFFFFFFFFFFFFk.",
    ".kFFFFFFFFFFFFk.",
    "..kFFFFFFFFFFk..",
    "...kkkkkkkkkk...",
];
/** Red at the top left, yellow-green at the bottom left, blue on the right. */
function rainbow(x: number, y: number, w: number, h: number): string {
    const u = x / w;
    const v = y / h;
    if (u > 0.55) return u > 0.7 || v < 0.3 ? "#3d7bf5" : "#2fa8e8";
    if (v < 0.4) return u < 0.35 ? "#f2453d" : "#e8608e";
    if (v < 0.65) return u < 0.3 ? "#f5a623" : "#5cc96b";
    return u < 0.35 ? "#c8e03a" : "#3fb86f";
}
const agy: Chibi = {
    head: { front: { top: [11, 1], tuft: [12, 0], ears: [[5, 4], [13, 2]], pin: [12, 2], eyes: { x: [6, 10], y: 6 } } },
    brightRims: true,
    chin: 11,
    palette: { k: "#1c1c22", F: rainbow },
    frame(pose, step) {
        if (pose === "walk" && step % 2) return ["................", ...AGY.slice(0, -1)];
        if (pose === "sleep") return edit(AGY, { 6: "..kFFFFFFFFFFFk.", 7: "..kFFkkFFkkFFFk." });
        return AGY;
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
        if (pose === "idle" && step % 8 === 7) return edit(OPENCODE, { 4: ".khsKKKKKKKKsgk.", 6: ".khsKKKKKKKKsgk." }); // blink
        return OPENCODE;
    },
};

// --- DeepSeek: a plump blue whale with a pale grooved belly, side fins and a fluke; it spouts while it works
const WHALE_BODY: PixelMap = [
    ".....dddddd.....",
    "...ddbbbbbbdd...",
    "..dbllbbbbbbbd..",
    ".dbllbbbbbbbbbd.",
    ".dbwnbbbbbbwnbd.",
    ".dbnnbbbbbbnnbd.",
    ".dbccbbbbbbccbd.",
    ".dbbdbbbbbbdbbd.",
    "ddbbvddddddvbbdd",
    "dbdvvvvvvvvvvdbd",
    "dBdvuvvuuvvuvdBd",
    ".ddBvuvuuvuvBdd.",
    "..dBBvvvvvvBBd..",
    "...dddddddddd...",
];
const WHALE_FEET: PixelMap = ["...dBBd..dBBd...", "...dddd..dddd..."];
const WHALE = [...WHALE_BODY, ...WHALE_FEET];
const WHALE_SIDES: Sides = {
    front: WHALE_BODY,
    back: edit(WHALE_BODY, {
        4: ".dbbbbbbbbbbbbd.",
        5: ".dbbbbbbbbbbbbd.",
        6: ".dbbddbbbbddbbd.",
        7: ".dbdlldbbdlldbd.",
        8: "ddbdlbbddbbldbdd",
        9: "dbdbdbbbbbbdbdbd",
        10: "dBdBBddbbddBBdBd",
        11: ".ddBBBdbbdBBBdd.",
        12: "..dBBBdBBdBBBd..",
    }),
    side: [
        "................",
        "dd.dd..ddddd....",
        "dbdbd.dbbbbbdd..",
        "dbbbddbllbbbbbd.",
        ".dbbdbllbbbbbbbd",
        ".dbbbbbbbbbbwnbd",
        ".dbbbbbbbbbbnnbd",
        "..dbbbbbbbbbccbd",
        "..dBbbbbbbdbbbbd",
        "..dBbbdddbvddddd",
        "...dBdbbbdvvvvvd",
        "...dBdBBdvuvuvd.",
        "....dBddvvuvvvd.",
        ".....ddddddddd..",
    ],
};
const WHALE_LEGS: Legs = {
    front: [
        ["...dBBd..dBBd...", "...dddd...dd...."],
        ["...dBBd...dd....", "...dBBd.........", "....dd.........."],
        ["...dBBd..dBBd...", "....dd...dddd..."],
        ["....dd...dBBd...", ".........dBBd...", "..........dd...."],
    ],
    side: [
        ["....dffd..dBBd..", ".....dd...dddd.."],
        [".....dffddBBd...", "......ddddBBd...", "..........dd...."],
        ["....dBBd..dffd..", "....dddd...dd..."],
        [".....dBBddffd...", "......ddddffd...", "..........dd...."],
    ],
};
/** Out of the blowhole: a drop, the jet, the splash, and the drops coming down. All as tall, so nothing over it jumps. */
const SPOUT: readonly PixelMap[] = [
    ["................", "................", "................", ".......cc......."],
    ["................", ".......ww.......", ".......cc.......", ".......cc......."],
    [".....cwwwwc.....", "....cw.cc.wc....", ".......cc.......", ".......cc......."],
    ["....c.wwww.c....", "...c...cc...c...", "...w........w...", ".......cc......."],
];
const deepseek: Chibi = {
    head: {
        front: { top: [7, 0], tuft: [4, 1], ears: [[3, 1], [12, 1]], pin: [12, 1], eyes: { x: [4, 11], y: 4 } },
        side: { top: [9, 0], tuft: [8, 0], ears: [[6, 1], [13, 2]], pin: [7, 1], eyes: { x: [12], y: 4 } },
    },
    brightRims: true,
    chin: 8,
    walkMs: 125,
    above: SPOUT[0]!.length,
    palette: { d: "#16266e", b: "#3f66f2", l: "#8fabff", B: "#2c4bc9", f: "#22389b", v: "#e8f1ff", u: "#b4c9f5", w: "#ffffff", n: "#0f1a45", c: "#6fe0f7" },
    frame(pose, step, facing = "down") {
        if (pose === "walk") return fourStep(WHALE_SIDES, WHALE_LEGS, step, facing);
        if (pose === "sleep") return edit(WHALE, { 4: ".dbbbbbbbbbbbbd.", 5: ".dbbbbbbbbbbbbd.", 6: ".dnnnbbbbbbnnnd.", 7: ".dbbbbbbbbbbbbd." });
        if (pose === "work") {
            // the fins paddle
            const body = step % 2 ? edit(WHALE, { 7: "ddbbdbbbbbbdbbdd", 8: "dbdbvddddddvbdbd", 9: "dBdvvvvvvvvvvdBd", 10: ".ddvuvvuuvvuvdd." }) : WHALE;
            return [...SPOUT[step % 4]!, ...body];
        }
        if (pose === "idle" && step % 8 === 7) return edit(WHALE, { 4: ".dbbbbbbbbbbbbd.", 5: ".dbnnbbbbbbnnbd.", 6: ".dbbbbbbbbbbbbd." }); // blink
        return WHALE;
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

// Gemini and Antigravity are both Google's: they share the rainbow drop
const CHIBIS: Record<string, Chibi> = { claude, codex, agy, gemini: agy, grok, copilot, qwen, opencode, deepseek };

/** Chibi for a mascot id: a harness (the AgentMark ids: claude, codex, agy, ...) or a model's; unknown ones get the blob. */
export const chibiFor = (id: string): Chibi => CHIBIS[id] ?? blob;

/** Mascot by model id, first match wins ("deepseek-r1-distill-..." is a DeepSeek whatever it was distilled into). */
const MODEL_MASCOTS: readonly (readonly [RegExp, string])[] = [
    [/deepseek/i, "deepseek"],
    [/claude/i, "claude"],
    [/gpt|codex|(?:^|[^a-z0-9])o[134](?![a-z0-9])/i, "codex"],
    [/gemini/i, "gemini"],
];

/**
 * Which mascot a session gets. DeepSeek is always the whale. Otherwise a harness with a mascot of its own keeps it, and
 * OpenCode or one without any goes by the model it runs; with nothing to go by it is the harness.
 */
export function resolveChibiFlavor(harness: string | null, modelId: string | null | undefined): string {
    const id = harness ?? "other";
    const byModel = MODEL_MASCOTS.find(([model]) => model.test(modelId ?? ""))?.[1];
    if (!byModel || (byModel !== "deepseek" && id !== "opencode" && Object.hasOwn(CHIBIS, id))) return id;
    return byModel;
}
