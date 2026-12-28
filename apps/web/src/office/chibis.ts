// The harness chibis. They look like each harness's own mascot and are the same in every office style
// (they never read style tokens). Pixel maps: one string per row, one char per pixel, "." = clear.

export type Pose = "idle" | "work" | "sleep" | "walk";
export type PixelMap = readonly string[];
/** A color, or a function of the pixel position (for gradients). */
export type Ink = string | ((x: number, y: number, w: number, h: number) => string);
/** Which way a walking agent is headed on screen. */
export type Facing = "left" | "right" | "up" | "down";
/** `facing` only matters to a walk, and only to chibis that are drawn from more than the front. */
export type Chibi = {
    palette: Record<string, Ink>;
    frame: (pose: Pose, step: number, facing?: Facing) => PixelMap;
    /** Milliseconds per walk step, when it differs from the room's own tick. */
    walkMs?: number;
    /** How many rows down the face ends: a blanket covers it from there. */
    chin: number;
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
    chin: 6,
    palette: { k: "#6b6378", w: "#e9e4ef" },
    frame(pose) {
        return pose === "sleep" ? edit(BLOB, { 3: ".kwwwwwwwwwwk.", 4: ".kwkkwwwwkkwk." }) : BLOB;
    },
};

const CHIBIS: Record<string, Chibi> = { claude, codex, agy, grok, copilot, qwen };

/** Chibi for a harness id (the AgentMark ids: claude, codex, agy, ...); unknown ones get the blob. */
export const chibiFor = (harness: string): Chibi => CHIBIS[harness] ?? blob;
