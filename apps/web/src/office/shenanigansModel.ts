import { roomOf, type Speaker } from "./chatterModel";
import { compactAt } from "./compactModel";

type Trick = "spin" | "jitters" | "repair" | "vending" | "party" | "slump" | "duck" | "panic";
type Show = { trick: Trick; lead: Speaker; partner?: Speaker };

// One shared stage every third chatter slot. Rotate acts separately from actors
// so a crowded kitchen can't drown out a lone desk or a repair visit.
export function showAt(people: Speaker[], slot: number): Show | null {
    if (slot % 3 !== 2) return null;
    const turn = Math.floor(slot / 3);
    const cast = [...people].sort((a, b) => a.id.localeCompare(b.id));
    const shows = new Map<Trick, Show[]>();
    for (const lead of cast) {
        const add = (trick: Trick, partner?: Speaker) => {
            const options = shows.get(trick) ?? [];
            options.push({ trick, lead, partner });
            shows.set(trick, options);
        };
        if (lead.topic === "desk") add("spin");
        if (lead.topic === "desk" || lead.topic === "work") {
            add("slump");
            add("duck");
            add("panic");
        }
        if (lead.topic === "repair") add("repair");
        if (lead.topic === "coffee" || lead.source === "vending") add("jitters");
        if (lead.source === "vending") add("vending");
        const room = roomOf(lead.topic);
        if (room === "kitchen" || room === "lounge") {
            const mate = cast.find((p) => p.id !== lead.id && roomOf(p.topic) === room && Math.hypot(p.x - lead.x, p.y - lead.y) <= 3);
            if (mate) add("party", mate);
        }
    }
    if (!shows.size) return null;
    const options = [...shows.values()][turn % shows.size]!;
    return options[Math.floor(turn / shows.size) % options.length]!;
}

type Icon = "star" | "bolt" | "impact" | "smoke" | "spark" | "snack" | "note" | "sweat" | "duck" | "bulb" | "boot" | "streak";
type Particle = { icon: Icon; x: number; y: number };
const tau = Math.PI * 2;
const unit = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => (1 - Math.cos(Math.PI * unit(n))) / 2;
const arc = (n: number) => 4 * unit(n) * (1 - unit(n));

// Art pixels relative to the feet. Positive compression widens the silhouette.
export function frameAt(trick: Trick, t: number) {
    if (t < 0 || t >= 3600) return null;
    const particles: Particle[] = [];
    const put = (icon: Icon, x: number, y: number) => particles.push({ icon, x: Math.round(x), y: Math.round(y) });
    const burst = (icon: Icon, u: number) => {
        if (u < 0 || u >= 1) return;
        for (const side of [-1, 1]) {
            put(icon, side * (6 + 8 * Math.sqrt(u)), -15 - 8 * arc(u) + side * 2);
            put(icon, side * (3 + 6 * u), -18 - 12 * Math.sqrt(u));
        }
    };
    let dx = 0, dy = 0, tilt = 0, squeeze = 0;
    let yaw = 0, propX = 0;
    let text: string | null = null;
    let compact = null;
    switch (trick) {
        case "spin": {
            const wind = arc(t / 300);
            const spin = ease((t - 250) / 1700);
            const dizzy = unit((t - 1950) / 1400);
            yaw = 4 * tau * spin;
            tilt = -0.32 * wind + 0.32 * Math.sin(dizzy * tau * 3) * (1 - dizzy);
            dy = -4 * arc(spin);
            squeeze = 0.2 * wind - 0.08 * arc(spin) + 0.2 * arc((t - 1880) / 220);
            if (spin > 0 && spin < 1) burst("streak", (t % 320) / 320);
            if (spin === 1 && dizzy < 1) for (const phase of [0, 2, 4]) {
                const a = dizzy * tau * 2 + phase;
                put("star", 10 * Math.cos(a), -22 + 3 * Math.sin(a));
            }
            text = t < 1400 ? "wheee 🌀" : t >= 1950 && t < 3200 ? "which way's up? 💫" : null;
            break;
        }
        case "jitters": {
            const u = unit((t - 300) / 2000);
            const shake = Math.sin(tau * 21 * u) * (1 - u ** 12);
            dx = 2.4 * shake;
            squeeze = 0.22 * arc(t / 300) - 0.13 * Math.abs(shake) + 0.16 * arc((t - 2300) / 180) - 0.06 * arc((t - 2480) / 180);
            if (u > 0 && u < 1) put("bolt", Math.floor(t / 120) % 2 ? 10 : -10, -12 - (t % 240) / 24);
            if (t >= 300 && t < 2300) text = "I CAN SEE TIME ⚡";
            break;
        }
        case "repair": {
            const kick = t % 800;
            if (t < 1600) {
                const pull = arc(kick / 340);
                const hit = arc((kick - 300) / 240);
                tilt = -0.24 * pull + 0.3 * hit - 0.1 * arc((kick - 540) / 250);
                dx = -2 * pull + 3 * hit;
                squeeze = 0.15 * pull - 0.1 * hit;
                propX = Math.round(2 * hit - arc((kick - 530) / 160));
                if (hit) put("boot", 4 + 9 * hit, -2 - 3 * hit);
                if (kick >= 400 && kick < 640) put("impact", 14, -10);
            }
            for (const start of [1300, 1480, 1660]) {
                const u = (t - start) / 740;
                if (u >= 0 && u < 1) put("smoke", 9 + 3 * Math.sin(u * 5), -11 - u * 15);
            }
            burst("spark", (t - 2250) / 700);
            text = t < 1300 ? "rebooting manually 💢" : t >= 2250 && t < 3500 ? "fixed it" : null;
            break;
        }
        case "vending": {
            const struggle = Math.sin(tau * t / 300) * arc(t / 1800);
            const pop = unit((t - 1800) / 850);
            propX = Math.round(-2 * struggle);
            dx = 3 * struggle;
            tilt = 0.27 * struggle;
            squeeze = 0.14 * Math.abs(struggle) + 0.25 * arc((t - 1550) / 250) - 0.2 * arc(pop * 3) + 0.1 * arc(pop * 3 - 1);

            burst("star", (t - 1800) / 550);
            if (t >= 1800 && t < 3250) put("snack", 2 + 8 * pop, -10 - 19 * arc(pop) + 4 * pop);
            text = t < 1500 ? "c'mon... please" : t >= 2150 && t < 3350 ? "SNACK VICTORY" : null;
            break;
        }
        case "party": {
            if (t >= 3200) return null;
            const beat = t % 640;
            const hop = arc((beat - 130) / 330);
            dy = -6 * hop;
            tilt = 0.23 * hop * (t % 1280 < 640 ? 1 : -1);
            squeeze = 0.19 * arc(beat / 130) - 0.14 * hop + 0.24 * arc((beat - 460) / 120) - 0.04 * arc((beat - 580) / 60);
            for (const side of [-1, 1]) put("note", side * (10 + 2 * hop), -14 - ((t + side * 200) % 800 + 800) % 800 / 55);
            if (t < 1600) text = "vibe check 🎵";
            break;
        }
        case "slump": {
            const drop = ease((t - 250) / 230) - ease((t - 2200) / 700);
            squeeze = -0.09 * arc(t / 250) + 0.36 * drop + 0.14 * arc((t - 410) / 210) - 0.06 * arc((t - 2700) / 400);
            tilt = 0.26 * drop;
            if (t >= 480 && t < 1500) put("sweat", 8, -14 + 8 * ((t - 480) / 1020) ** 2);
            if (t < 2200) text = "git blame: me";
            break;
        }
        case "duck": {
            put("duck", 10, -5);
            const jump = arc((t - 1650) / 750);
            dy = -12 * jump;
            tilt = -0.17 * arc(t / 1400);
            squeeze = 0.27 * arc((t - 1400) / 250) - 0.18 * jump + 0.25 * arc((t - 2400) / 170) - 0.08 * arc((t - 2570) / 220);
            if (t >= 1650 && t < 3150) put("bulb", -12, -20 + dy);
            burst("star", (t - 1650) / 550);
            text = t < 1400 ? "so the bug is..." : t >= 1700 && t < 3150 ? "OHHH 💡" : null;
            break;
        }
        case "panic": {
            const u = unit(t / 1100);
            tilt = 0.24 * Math.sin(6 * tau * u * u);
            squeeze = -0.15 * u * (1 - ease((t - 930) / 170));
            if (t < 1100) put("sweat", t % 400 < 200 ? -10 : 10, -21 + (t % 200) / 20);
            compact = compactAt(t - 1100);
            text = t < 1050 ? "99% context 💀" : compact?.label ? "/compact" : t >= 2350 && t < 3500 ? "much better ✨" : null;
        }
    }
    // Directional packs show the back and profiles. Narrow the silhouette
    // on each quarter turn so front-only packs also read as spinning.
    const facing = (["down", "right", "up", "left"] as const)[Math.round(yaw * 4 / tau) % 4]!;
    const width = 0.48 + 0.52 * Math.abs(Math.cos(yaw));
    return {
        dx, dy, tilt, yaw, facing, propX, width, particles, text,
        x: compact?.x ?? (1 + squeeze * 0.55) * width,
        y: compact?.y ?? 1 - squeeze,
        burst: compact?.burst ?? 0,
    };
}

export const pixels: Record<Icon, string[]> = {
    star: ["..y..", ".ywy.", "yywyy", ".ywy.", ".y.y."],
    spark: ["..g..", "..g..", "ggwgg", "..g..", "..g.."],
    bolt: ["..yy", ".yy.", "yyyy", ".yy.", ".y.."],
    impact: ["r.r.r", ".r.r.", "r.w.r", ".r.r.", "r.r.r"],
    smoke: [".ss..", "swws.", "wwwws", ".ssw."],
    snack: ["rrrrr", ".yyy.", ".ywy.", ".yyy.", "rrrrr"],
    note: [".ppp", ".p.p", ".p..", "pp..", "pp.."],
    sweat: [".b.", ".bb", "bwb", ".b."],
    duck: ["...yy.", "...ykr", "y.yyy.", "yyyyy.", ".yyy.."],
    bulb: [".yyy.", "ywwwy", "ywwwy", ".yyy.", ".kkk.", "..w.."],
    boot: ["kkk...", "kbwkkk", "kbbbwk", "kkkkkk"],
    streak: ["bwww"],
};
