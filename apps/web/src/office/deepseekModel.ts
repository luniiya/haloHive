import type { Chibi, Facing, Head, PixelMap, Pose } from "./chibis";
import { palette, rows, wagRows } from "./deepseekA2.json";

// A2 Plush & Detailed. Keep both supplied tail frames intact at rest.
function compose(pose: Pose, step: number, facing: Facing): PixelMap {
    const walking = pose === "walk";
    const turning = walking || pose === "idle";
    const side = turning && (facing === "left" || facing === "right");
    const back = turning && facing === "up";
    const pixels = (pose !== "sleep" && step % 4 >= 2 ? wagRows : rows).map((row) => [...row]);
    function stamp(x: number, y: number, ink: string) {
        pixels[y]!.splice(x, ink.length, ...ink);
    }
    if (back) {
        for (let y = 12; y <= 26; y++) stamp(5, y, "bcccdcccccdcccb");
    } else if (pose === "sleep" || (pose === "idle" && step === 7)) {
        for (const x of [5, 15]) {
            for (let y = 15; y <= 18; y++) stamp(x, y, y === 17 ? "LDDDL" : "SSSSS");
        }
    } else if (side) {
        for (let y = 14; y <= 19; y++) stamp(5, y, "b" + pixels[y]!.slice(5, 20).join(""));
    }
    if (pose === "work") {
        const x = step % 2 ? 5 : 17;
        stamp(x, 23, "KssK");
        stamp(x, 24, "KSSK");
        stamp(x, 25, "KwwK");
    }
    if (walking) {
        // Bob within 34 rows and lift alternate shoes.
        if (step % 2 === 0) {
            pixels.splice(29, 2);
            pixels.unshift(Array(32).fill("."), Array(32).fill("."));
        }
        const x = step % 4 < 2 ? 8 : 14;
        stamp(x, 31, "KKKKK");
        for (const y of [32, 33]) stamp(x, y, ".....");
    }
    return pixels.map((row) => (side && facing === "left" ? row.reverse() : row).join(""));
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

const front: Head = { top: [7, 0], ears: [[2, 3], [13, 3]], pin: [12, 3], eyes: { x: [4, 8], y: 8 } };
export const deepseek: Chibi = {
    head: { front, side: { ...front, eyes: { x: [4, 9], y: 8 } } },
    brightRims: true,
    chin: 11,
    walkMs: 125,
    palette,
    frame: (...args) => frame(...args).outline,
    detail: (...args) => frame(...args).detail,
};
