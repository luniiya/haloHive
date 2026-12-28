import { expect, it } from "vitest";
import { compactAt } from "./compactModel";
import { frameAt, pixels, showAt } from "./shenanigansModel";

const desk = { id: "a", topic: "desk", x: 1, y: 1 } as const;
const coffee = { ...desk, topic: "coffee" } as const;
const vending = { ...desk, id: "b", topic: "eat", source: "vending" } as const;
const tricks = ["spin", "jitters", "repair", "vending", "party", "slump", "duck", "panic"] as const;
const icons = (trick: typeof tricks[number], t: number) => frameAt(trick, t)!.particles.map((p) => p.icon);

it("reserves two whole chatter slots between shows and rotates eligible roles", () => {
    expect(showAt([], 2)).toBeNull();
    expect(showAt([desk], 0)).toBeNull();
    expect(showAt([desk], 1)).toBeNull();
    expect([2, 5, 8, 11].map((s) => showAt([desk], s)?.trick)).toEqual(["spin", "slump", "duck", "panic"]);
    expect(showAt([{ ...desk, topic: "work" }], 2)?.trick).not.toBe("spin");
    expect(showAt([{ ...desk, topic: "repair" }], 2)?.trick).toBe("repair");
    expect(showAt([vending], 2)?.trick).toBe("jitters");
    expect(showAt([vending], 5)?.trick).toBe("vending");
    expect(showAt([{ ...vending, source: "table" }], 5)).toBeNull();
});

it("shares one clock only with a nearby partner in the same room", () => {
    const mate = { ...vending, source: "table" };
    expect(showAt([coffee, mate], 5)).toEqual({ lead: coffee, partner: mate, trick: "party" });
    expect(showAt([mate, coffee], 5)).toEqual(showAt([coffee, mate], 5));
    expect(showAt([coffee, { ...mate, x: 5 }], 5)?.partner).toBeUndefined();
    const tv = { ...mate, topic: "tv" } as const;
    expect(showAt([coffee, tv], 5)?.partner).toBeUndefined();
    expect(showAt([tv, { ...desk, topic: "fish" }], 2)?.trick).toBe("party");
});

it.each(tricks)("bounds %s and snaps every particle to art pixels", (trick) => {
    expect(frameAt(trick, -1)).toBeNull();
    expect(frameAt(trick, 3600)).toBeNull();
    for (let t = 0; t < 3600; t += 33) {
        const f = frameAt(trick, t);
        if (!f) continue;
        expect([f.dx, f.dy, f.tilt, f.x, f.y].every(Number.isFinite)).toBe(true);
        for (const p of f.particles) {
            expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
            expect(pixels[p.icon].length).toBeGreaterThan(0);
        }
    }
});

it("winds up, spins four turns and staggers to a stop", () => {
    expect(frameAt("spin", 150)!.tilt).toBeLessThan(0);
    expect(icons("spin", 900)).toContain("streak");
    expect(frameAt("spin", 1950)!.yaw).toBeCloseTo(8 * Math.PI);
    expect(icons("spin", 2300)).toEqual(["star", "star", "star"]);
    expect(frameAt("spin", 2050)!.tilt).toBeGreaterThan(0);
    expect(frameAt("spin", 1100)?.facing).toBe("down");
    expect(frameAt("spin", 1100)?.yaw).toBeCloseTo(4 * Math.PI);
    expect(icons("spin", 3400)).toEqual([]);
});

it("winds up before two seconds of caffeine and rebounds", () => {
    expect(frameAt("jitters", 150)!.y).toBeLessThan(1);
    expect(frameAt("jitters", 325)!.dx).toBeGreaterThan(2);
    expect(frameAt("jitters", 375)!.dx).toBeLessThan(-2);
    expect(icons("jitters", 2299)).toContain("bolt");
    expect(icons("jitters", 2300)).toEqual([]);
    expect(frameAt("jitters", 2570)!.y).toBeGreaterThan(1);
});

it("kicks twice, smokes, then flashes green", () => {
    for (const t of [0, 800]) {
        expect(frameAt("repair", t + 170)!.dx).toBeLessThan(0);
        expect(frameAt("repair", t + 420)?.propX).toBe(2);
        expect(icons("repair", t + 420)).toEqual(["boot", "impact"]);
        expect(icons("repair", t + 700)).not.toContain("boot");
    }
    expect(icons("repair", 1700)).toEqual(["smoke", "smoke", "smoke"]);
    expect(icons("repair", 2500)).toContain("spark");
    expect(frameAt("repair", 2500)?.text).toBe("fixed it");
});

it("rocks the machine, launches the snack and catches it", () => {
    expect(frameAt("vending", 675)!.propX).toBeLessThan(0);
    expect(frameAt("vending", 675)!.dx).toBeGreaterThan(0);
    expect(frameAt("vending", 825)!.dx).toBeLessThan(0);
    expect(icons("vending", 1799)).toEqual([]);
    expect(frameAt("vending", 2225)?.particles.find((p) => p.icon === "snack")).toEqual({ icon: "snack", x: 6, y: -27 });
    expect(frameAt("vending", 2650)?.particles[0]?.y).toBe(-6);
});

it("crouches, bounces on alternating sides and lands on the beat", () => {
    expect(frameAt("party", 65)!.y).toBeLessThan(1);
    expect(frameAt("party", 295)!.dy).toBe(-6);
    expect(frameAt("party", 935)!.tilt).toBe(-frameAt("party", 295)!.tilt);
    expect(icons("party", 935)).toEqual(["note", "note"]);
    expect(frameAt("party", 520)!.x).toBeGreaterThan(1);
    expect(frameAt("party", 3200)).toBeNull();
});

it("slumps past the hold pose and recovers", () => {
    expect(frameAt("slump", 125)!.y).toBeGreaterThan(1);
    expect(frameAt("slump", 515)!.y).toBeLessThan(frameAt("slump", 1500)!.y);
    expect(icons("slump", 700)).toContain("sweat");
    expect(frameAt("slump", 3200)?.y).toBe(1);
});

it("confides in a duck, loads up, jumps and rebounds", () => {
    expect(icons("duck", 500)).toEqual(["duck"]);
    expect(frameAt("duck", 1525)!.y).toBeLessThan(1);
    expect(frameAt("duck", 2025)!.dy).toBe(-12);
    expect(icons("duck", 2025)).toContain("bulb");
    expect(frameAt("duck", 2485)!.y).toBeLessThan(1);
    expect(frameAt("duck", 2680)!.y).toBeGreaterThan(1);
});

it("panics into the original squeeze, hold, spring and relief", () => {
    expect(icons("panic", 900)).toContain("sweat");
    expect(frameAt("panic", 900)?.tilt).not.toBe(0);
    for (const age of [0, 125, 250, 999, 1100, 1150, 1350, 1499]) {
        const { x, y, burst, label } = compactAt(age)!;
        expect(frameAt("panic", 1100 + age)).toMatchObject({ x, y, burst });
        expect(frameAt("panic", 1100 + age)?.text === "/compact").toBe(label);
    }
    expect(frameAt("panic", 2900)?.text).toBe("much better ✨");
});
