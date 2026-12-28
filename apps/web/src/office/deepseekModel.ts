import type { Chibi, Facing, Head, PixelMap, Pose } from "./chibis";
import { palette, parts } from "./deepseekParts.json";

// clawd-office's detailed sprite mirrors within the 28-column head. Two spare
// columns on either side leave room for the tail in a 16-pixel square.
function compose(pose: Pose, step: number, facing: Facing): PixelMap {
    const walking = pose === "walk";
    const turning = walking || pose === "idle";
    const back = turning && facing === "up";
    const side = turning && (facing === "left" || facing === "right");
    const work = pose === "work";
    const sleep = pose === "sleep";
    const swing = step % 2 === 0;
    const bob = walking && swing ? 2 : 0;
    const rows = Array.from({ length: 32 + bob }, () => Array<string>(32).fill("."));
    function put(name: keyof typeof parts, mirror = false, dx = 0) {
        const part = parts[name];
        part.rows.forEach((row, j) => {
            for (const [i, ink] of [...row].entries()) {
                if (ink === ".") continue;
                const x = part.x + i;
                const y = part.y + j;
                const column = 2 + dx + (mirror ? 27 - x : x);
                // Continue the blue hair over the face when walking away.
                rows[y + bob]![column] = back && ink === "S" && name === "head" ? (y >= 20 ? "t" : "H") : ink;
            }
        });
    }
    const wag = !sleep && step % 4 >= 2;
    put(wag ? "tail1" : "tail0", side, walking && wag ? (side ? -1 : 1) : 0);
    put(walking ? (swing ? "legsA" : "legsB") : work ? "legsSit" : "legs");
    put("body");
    for (const right of [false, true]) {
        if (walking && right === swing) put("armOut", right);
        else if (work) {
            if (right !== swing) put("armFwd", right);
        } else put("armDown", right);
    }
    put("head");
    put("cowlick");
    put("badge", back);
    put("bow", back);
    if (!back) {
        const look = side ? 2 : 0;
        const eye = sleep || (pose === "idle" && step === 7) ? "eyeClosed" : work ? "eyeHappy" : "eyeOpen";
        for (const right of [false, true]) {
            put("blush", right, look);
            put(eye, right, look);
        }
        put(work ? "mouthOpen" : "mouth", false, look);
    }
    if (work) put("armUp", swing);
    // On the high step, extend the socks to keep the shoes on the floor.
    if (walking && !bob) rows.splice(30, 0, rows[29]!, rows[30]!);
    return rows.map((row) => (side && facing === "left" ? row.toReversed() : row).join(""));
}

// Keep head anchors, hats and hit boxes on the office grid. Only paint uses
// the original half-pixels. Cache both maps for the eight-tick animation loop.
const frames = new Map<string, { detail: PixelMap; outline: PixelMap }>();
function frame(pose: Pose, step: number, facing: Facing = "down") {
    const key = `${pose}:${step % 8}:${facing}`;
    let cached = frames.get(key);
    if (!cached) {
        const detail = compose(pose, step % 8, facing);
        const outline = Array.from({ length: detail.length / 2 }, (_, y) =>
            Array.from({ length: 16 }, (_, x) => {
                const block = detail[2 * y]!.slice(2 * x, 2 * x + 2) + detail[2 * y + 1]!.slice(2 * x, 2 * x + 2);
                // Choose the same ink when the block is mirrored.
                return [...block].sort().find((ink) => ink !== ".") ?? ".";
            }).join(""),
        );
        cached = { detail, outline };
        frames.set(key, cached);
    }
    return cached;
}

const front: Head = { top: [7, 0], ears: [[2, 3], [13, 3]], pin: [12, 3], eyes: { x: [5, 10], y: 8 } };
export const deepseek: Chibi = {
    head: { front, side: { ...front, eyes: { x: [6, 11], y: 8 } } },
    brightRims: true,
    chin: 11,
    walkMs: 125,
    palette: Object.fromEntries(Object.entries(palette).map(([key, color]) => [key, "#" + color])),
    frame: (...args) => frame(...args).outline,
    detail: (...args) => frame(...args).detail,
};
