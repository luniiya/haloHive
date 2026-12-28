// The little lamps both styles share. What they cast after dark is in lightsModel.

import { auraLampArt, type AuraLampKind } from "./auraLamps";
import { Painter } from "./paint";
import type { ItemSprite } from "./styles/types";

const SHADOW = "rgba(20, 16, 30, 0.14)";
export type LampKind = "mushroomLamp" | "moonLamp" | "lantern" | "starLamp" | AuraLampKind;

function lampBase(h: number, line: string): Painter {
    return new Painter(16, h)
        .rect(3, h - 3, 11, 2, SHADOW).rect(5, h - 1, 9, 1, SHADOW)
        .rect(5, h - 2, 7, 1, SHADOW)
        .box(4, h - 5, 8, 4, "#99604b", line)
        .rect(5, h - 4, 5, 1, "#ffda99").rect(5, h - 3, 2, 1, "#d9915c");
}

/** A red-capped mushroom with white spots. */
function mushroom(line: string): ItemSprite {
    const p = lampBase(20, line);
    p.map(0, 1, [
        ".....######.....", "...##hhhhrr##...", "..#hhWWrrrrrr#..", ".#hWWWrrrrWWrd#.",
        ".#hrrrrrrrWWrd#.", "#hrrrWWrrrrrrdd#", "#rrrWWWrrrWrrdd#", ".#drrrrrrrWddd#.",
        "..#dddddddddd#..", "...##tttttc##...", ".....#tttc#.....", ".....#Wwtc#.....",
        ".....#Wwtc#.....", ".....#Wwtc#.....", ".....#wwtc#.....", "......####......",
    ], { "#": line, h: "#ffb293", r: "#ff6872", d: "#be405e", W: "#fffefa", w: "#fff0d6", t: "#ffd295", c: "#c27b58" });
    return p.done();
}

/** A glowing moon on a wooden foot. */
function moon(line: string): ItemSprite {
    const p = lampBase(24, line);
    p.rect(6, 18, 4, 2, line).rect(7, 18, 2, 2, "#c99a6b");
    const half = (y: number) => Math.round(7 * Math.sqrt(Math.max(0.15, 1 - ((y - 6.5) / 7) ** 2)));
    for (let y = 0; y < 14; y++) p.rect(8 - half(y) - 1, 5 + y, half(y) * 2 + 2, 1, line);
    for (let y = 1; y < 13; y++) {
        const radius = half(y);
        for (let x = -radius; x < radius; x++) {
            const distance = (x + 2) ** 2 + (y - 5) ** 2;
            p.px(8 + x, y + 5, distance < 10 ? "#ffffec" : distance < 36 ? "#fff3c4" : distance < 51 ? "#ffda87" : "#e49a59");
        }
    }
    p.rect(4, 9, 3, 2, "#f0d99a").rect(9, 13, 2, 2, "#f0d99a").rect(10, 7, 2, 2, "#f0d99a");
    return p.done();
}

/** A paper lantern hanging from a little crook. */
function lantern(line: string): ItemSprite {
    const p = lampBase(32, line);
    p.box(2, 1, 3, 28, "#bc784b", line).box(2, 1, 11, 3, "#e5aa66", line)
        .rect(4, 4, 4, 1, line).rect(4, 5, 2, 1, line).rect(10, 3, 1, 4, line)
        .rect(3, 27, 4, 2, line).rect(4, 27, 2, 1, "#bc784b");
    p.box(7, 6, 7, 3, "#ffd56b", line).box(7, 17, 7, 3, "#dd9347", line);
    p.box(6, 8, 9, 10, "#ed5847", line).rect(6, 10, 9, 6, "#ed5847")
        .rect(5, 10, 1, 6, line).rect(15, 10, 1, 6, line)
        .rect(7, 9, 5, 8, "#ff9860").rect(8, 9, 2, 7, "#ffe597").rect(13, 10, 1, 6, "#b83946");
    for (const y of [11, 14]) p.rect(6, y, 9, 1, "rgba(142, 41, 46, 0.26)");
    p.rect(10, 20, 1, 4, "#ffd56b").rect(9, 22, 3, 3, "#df5447").rect(9, 22, 1, 2, "#ffb957");
    return p.done();
}

/** A star on a stick that twinkles. */
function star(line: string): ItemSprite {
    const p = lampBase(28, line);
    p.box(7, 11, 3, 14, "#b9a8ee", line);
    p.map(0, 3, [
        ".......##.......", "......#hh#......", "......#hy#......", ".....#hhyy#.....",
        ".####hWWyyy####.", "#hhhhWWyyyyyyyd#", ".#yyyyyyyyyyyd#.", "..#yyyyyyyyd##..",
        "...#yyyyyydd#...", "...#yyyydydd#...", "..#yyyd##dydd#..", "..#yyd#..#ydd#..",
        "..#d##....##d#..", "..##........##..",
    ], { "#": line, h: "#fff5b0", W: "#ffffff", y: "#ffda6a", d: "#ed914c" });
    return {
        ...p.done(),
        live: true,
        overlay: (g, x, y, tick) => {
            g.fillStyle = "#ffffff";
            const [dx, dy] = ([[1, 3], [13, 2], [13, 15], [1, 14]] as const)[Math.floor(tick / 4) % 4]!;
            g.fillRect(x + dx, y + dy + 1, 3, 1);
            g.fillRect(x + dx + 1, y + dy, 1, 3);
        },
    };
}

export const lampArt = (line: string): Record<LampKind, ItemSprite> => ({ mushroomLamp: mushroom(line), moonLamp: moon(line), lantern: lantern(line), starLamp: star(line), ...auraLampArt(line) });
