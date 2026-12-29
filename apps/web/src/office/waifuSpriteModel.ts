import claude from "chibi-agents/sprites/claude";
import deepseek from "chibi-agents/sprites/deepseek";
import gemini from "chibi-agents/sprites/gemini";
import glm from "chibi-agents/sprites/glm";
import gpt from "chibi-agents/sprites/gpt";
import grok from "chibi-agents/sprites/grok";
import kimi from "chibi-agents/sprites/kimi";
import meta from "chibi-agents/sprites/meta";
import minimax from "chibi-agents/sprites/minimax";
import qwen from "chibi-agents/sprites/qwen";
import type { Chibi, Facing, Head, PixelMap, Pose } from "./chibis";

type Compose = (pose: Pose, step: number, facing: Facing) => PixelMap;

export function detailedChibi(palette: Chibi["palette"], head: Chibi["head"], compose: Compose): Chibi {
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

    return {
        head,
        brightRims: true,
        chin: 11,
        walkMs: 125,
        palette,
        frame: (...args) => frame(...args).outline,
        detail: (...args) => frame(...args).detail,
    };
}

// The nine centered designs share eye and shoe positions. A2 has its own offset layout.
const front: Head = { top: [7, 0], ears: [[2, 3], [13, 3]], pin: [12, 3], eyes: { x: [5, 10], y: 8 } };

/** The Pastel Chibi ids in chibi-agents that the office shows as waifus. */
export type WaifuKey = "gpt" | "gemini" | "glm" | "claude" | "qwen" | "grok" | "meta" | "kimi" | "minimax";

/** The office's Gemini winks with her right eye (x 18-23, rows 14-18); chibi-agents draws it open. */
const GEMINI_WINK = ["bbbbbb", "SSSSSb", "SSDDDS", "SDSSSD", "SSSSSL"];

// One import per sprite, so the build only ships these and not the whole chibi-agents catalog.
const PASTEL = { gpt, gemini, glm, claude, qwen, grok, meta, kimi, minimax, deepseek };

/** The front idle frame and palette from chibi-agents. The office composes its own poses from that frame. */
export function pastelArt(key: WaifuKey | "deepseek"): { rows: string[]; palette: Record<string, string> } {
    const { frames, palette } = PASTEL[key];
    // a copy: the imported sprite is shared
    const rows = frames.idle!.slice();
    if (key === "gemini") GEMINI_WINK.forEach((ink, i) => (rows[14 + i] = rows[14 + i]!.slice(0, 18) + ink + rows[14 + i]!.slice(24)));
    return { rows, palette };
}

export function waifuSprite(key: WaifuKey): Chibi {
    const { rows, palette } = pastelArt(key);
    return detailedChibi(palette, { front, side: front }, (pose, step, facing) => {
        const pixels = rows.slice();
        function stamp(x: number, y: number, ink: string) {
            const row = pixels[y]!;
            pixels[y] = row.slice(0, x) + ink + row.slice(x + ink.length);
        }

        const turning = pose === "walk" || pose === "idle";
        if (turning && facing === "up") {
            // Continue the hair over the face, keeping the outer silhouette and ornaments.
            for (let y = 14; y <= 21; y++) stamp(8, y, "bcccbhbbccbhbccb");
            stamp(9, 22, "hhhbhhhhhhhbhh");
        } else if (pose === "sleep" || (pose === "idle" && step === 7)) {
            for (const x of [8, 18]) {
                for (let y = 14; y <= 18; y++) stamp(x, y, y === 17 ? "LDDDL" : "SSSSS");
            }
            if (key === "gemini") stamp(23, 17, "S");
        }
        if (pose === "walk") {
            if (step % 2 === 0) {
                pixels.splice(29, 2);
                pixels.unshift(".".repeat(32), ".".repeat(32));
            }
            const x = step % 4 < 2 ? 10 : 17;
            stamp(x, 31, "KKKKK");
            stamp(x, 32, ".....");
            stamp(x, 33, ".....");
        }
        return turning && facing === "left" ? pixels.map((row) => [...row].reverse().join("")) : pixels;
    });
}
