// What is on the office TV. A channel lasts a while, with a blink of static in between; all from the shared tick.

type Box = (x: number, y: number, w: number, h: number, color: string) => void;

/** The screen's size in art pixels. */
const W = 26;
const H = 13;
/** Ticks (quarter seconds) per channel. */
export const CHANNEL_TICKS = 48;

/** Something `size` wide crossing the screen, clipped to it. */
const across = (tick: number, size: number, pace = 1) => (Math.floor(tick / pace) % (W + size)) - size;

const SHOWS: Record<string, (box: Box, tick: number) => void> = {
    // a cat flying through space on a rainbow
    rainbowCat(box, tick) {
        box(0, 0, W, H, "#23305c");
        for (let i = 0; i < 5; i++) box((i * 11 + W - (tick % W)) % W, (i * 5) % H, 1, 1, "#ffffff");
        const bob = tick % 4 < 2 ? 0 : 1;
        ["#ff5f7a", "#ffb14e", "#ffe45c", "#6fd88f", "#6fb4ff"].forEach((color, i) => box(0, 4 + i + bob, 13, 1, color));
        box(11, 4 + bob, 7, 5, "#ffc2d8");
        box(17, 3 + bob, 6, 5, "#b9b3c9");
        box(17, 2 + bob, 1, 1, "#b9b3c9");
        box(22, 2 + bob, 1, 1, "#b9b3c9");
        box(19, 5 + bob, 1, 1, "#23305c");
        box(21, 5 + bob, 1, 1, "#23305c");
    },
    // the evening news, with its ticker
    news(box, tick) {
        box(0, 0, W, H, "#3f5f9e");
        box(14, 2, 10, 6, "#9fd0ff");
        box(17, 3, 4, 3, "#6fd88f");
        box(5, 2, 5, 4, "#f0c4a0");
        box(4, 1, 7, 2, "#5a3a2a");
        box(3, 6, 9, 4, "#e05a6a");
        if (tick % 6 < 3) box(7, 5, 1, 1, "#7a2a3a");
        box(0, 10, W, 3, "#ffffff");
        for (let i = 0; i < 8; i++) box(((i * 7 - tick) % (W + 8) + W + 8) % (W + 8) - 4, 11, 4, 1, "#e0455a");
    },
    // a rocket going up
    launch(box, tick) {
        box(0, 0, W, H, "#10142e");
        for (let i = 0; i < 9; i++) box((i * 7) % W, (i * 5 + Math.floor(tick / 2)) % H, 1, 1, "#ffffff");
        const y = H - (Math.floor(tick / 2) % (H + 8));
        box(12, y, 2, 2, "#ff5f7a");
        box(11, y + 2, 4, 5, "#f2f4f9");
        box(12, y + 3, 2, 2, "#6fb4ff");
        box(10, y + 5, 1, 3, "#ff5f7a");
        box(15, y + 5, 1, 3, "#ff5f7a");
        box(12, y + 7, 2, 2 + (tick % 2), "#ffb14e");
    },
    // a nature documentary about the seal
    seal(box, tick) {
        box(0, 0, W, H, "#bfe6ff");
        box(0, 8, W, 5, "#4f9bd8");
        for (let x = 0; x < W; x += 6) box((x + Math.floor(tick / 3)) % W, 9 + (x % 3), 2, 1, "#ffffff");
        box(6, 6, 14, 4, "#ffffff");
        box(9, 3, 8, 4, "#ffffff");
        box(4, 8, 3, 1, "#ffffff");
        if (tick % 24 < 21) (box(11, 4, 1, 1, "#33303f"), box(15, 4, 1, 1, "#33303f"));
        box(13, 5, 1, 1, "#33303f");
    },
    // two bars and a ball, like it is 1972
    pong(box, tick) {
        box(0, 0, W, H, "#101010");
        for (let y = 1; y < H; y += 3) box(12, y, 1, 2, "#6a6a6a");
        const t = (tick % 16) / 8;
        const x = 2 + Math.round((t < 1 ? t : 2 - t) * 20);
        const y = 1 + Math.abs((tick % 20) - 10);
        box(x, y, 2, 2, "#ffffff");
        box(0, Math.min(H - 4, Math.max(0, y - 1)), 1, 4, "#ffffff");
        box(W - 1, Math.min(H - 4, Math.max(0, y - 2)), 1, 4, "#ffffff");
    },
    // cooking: a pancake that keeps getting flipped
    cooking(box, tick) {
        box(0, 0, W, H, "#ffe9c7");
        box(3, 0, 5, 4, "#ffffff");
        box(4, 4, 4, 3, "#f0c4a0");
        box(2, 7, 8, 6, "#ff8a6b");
        box(12, 10, 9, 2, "#33303f");
        box(21, 10, 4, 1, "#33303f");
        const up = [0, 3, 5, 6, 5, 3, 0, 0][tick % 8]!;
        box(14, 9 - up, 5, tick % 8 === 3 ? 2 : 1, "#d99a3a");
    },
    // the cartoon: something hopping over a hill
    cartoon(box, tick) {
        box(0, 0, W, H, "#9fdcff");
        box(0, 9, W, 4, "#6fc98a");
        box(19, 1, 4, 4, "#ffe45c");
        box(across(tick, 3), 7 - (tick % 4 < 2 ? 3 : 0), 3, 3, "#ff7fae");
    },
};
export const CHANNELS = Object.keys(SHOWS);

/** Draws what is on at `tick` into the screen whose top left corner is (x, y). */
export function drawShow(g: CanvasRenderingContext2D, x: number, y: number, tick: number) {
    const box: Box = (dx, dy, w, h, color) => {
        const left = Math.max(0, dx);
        const top = Math.max(0, dy);
        const right = Math.min(W, dx + w);
        const bottom = Math.min(H, dy + h);
        if (right <= left || bottom <= top) return;
        g.fillStyle = color;
        g.fillRect(x + left, y + top, right - left, bottom - top);
    };
    if (tick % CHANNEL_TICKS < 2) {
        for (let i = 0; i < W * H; i++) box(i % W, Math.floor(i / W), 1, 1, (i * 7 + tick * 13) % 5 < 2 ? "#e8e8f0" : "#55556a");
        return;
    }
    // jumps around the list instead of going through it in order
    const channel = (Math.floor(tick / CHANNEL_TICKS) * 3) % CHANNELS.length;
    SHOWS[CHANNELS[channel]!]!(box, tick);
}
