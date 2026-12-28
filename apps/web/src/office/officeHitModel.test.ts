import { describe, expect, it } from "vitest";
import { agentAtPoint, clientToTile, pastDragThreshold } from "./officeHitModel";

describe("office canvas selection", () => {
    const rect = { left: -20, top: 30, width: 400, height: 200 };
    const agent = { id: "worker", left: 40, top: 10, width: 16, height: 24 };
    const hit = (x: number, y: number, targets = [agent]) => agentAtPoint(targets, { x, y }, rect, 200, 100);

    it("hits the head and feet after pan and zoom, including art taller than 18 pixels", () => {
        expect(hit(76, 51)).toBe("worker");
        expect(hit(76, 97)).toBe("worker");
    });

    it("picks the last painted agent where two overlap", () => {
        expect(hit(76, 80, [agent, { ...agent, id: "resting", top: 20 }])).toBe("resting");
    });

    it("leaves furniture outside the character inert, even directly beneath their feet", () => {
        expect(hit(76, 98)).toBeNull();
        expect(hit(92, 80)).toBeNull();
        expect(hit(76, 80, [])).toBeNull();
    });

    it("allows touch jitter while distinguishing a mouse drag and a swipe", () => {
        const start = { x: 10, y: 10 };
        const moves = [14, 8, 17].map((x) => ({ x, y: 10 }));
        expect(moves.some((p) => pastDragThreshold(start, p, true))).toBe(false);
        expect(pastDragThreshold(start, moves[2]!, false)).toBe(true);
        expect(pastDragThreshold(start, { x: 18, y: 18 }, true)).toBe(true);
    });
});

it("maps fractional displayed bounds to the same agent and editor tile on either side of an edge", () => {
    const agent = { id: "worker", left: 32, top: 16, width: 16, height: 16 };
    for (let i = 1; i <= 60; i++) {
        const k = (2 + i / 100) / 1.5;
        const rect = { left: -20.5, top: 10.25, width: 160 * k, height: 80 * k };
        for (const dx of [-0.01, 0.01]) {
            const x = rect.left + (32 + dx) * k;
            const y = rect.top + 20 * k;
            expect(agentAtPoint([agent], { x, y }, rect, 160, 80)).toBe(dx < 0 ? null : "worker");
            expect(clientToTile({ clientX: x, clientY: y }, rect, 10, 5)).toMatchObject({ col: dx < 0 ? 1 : 2, row: 1 });
        }
    }
});
