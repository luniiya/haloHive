import { describe, expect, it } from "vitest";

import { readHeldSteerClaimLocalIds, selectDeliveringClaimToRejoin } from "./heldSteerClaims";

const steerA = { localId: "a", providerAction: "steer" };
const steerB = { localId: "b", providerAction: "steer" };
const sendC = { localId: "c", providerAction: "send" };

describe("selectDeliveringClaimToRejoin", () => {
    it("lets the next steer be claimed while the runner already holds the open steers", () => {
        const pick = selectDeliveringClaimToRejoin({
            delivering: [steerA, steerB],
            heldSteerClaimLocalIds: ["a", "b"],
            foregroundState: "active_steerable",
        });
        expect(pick).toEqual({ rejoin: null, heldSteerInFlight: true });
    });

    it("still rejoins a claim the runner does not report (lost ack, restart)", () => {
        const pick = selectDeliveringClaimToRejoin({
            delivering: [steerA, steerB],
            heldSteerClaimLocalIds: ["a"],
            foregroundState: "active_steerable",
        });
        expect(pick.rejoin).toBe(steerB);
    });

    it("never skips a held claim that is not a steer", () => {
        const pick = selectDeliveringClaimToRejoin({
            delivering: [sendC],
            heldSteerClaimLocalIds: ["c"],
            foregroundState: "active_steerable",
        });
        expect(pick.rejoin).toBe(sendC);
    });

    it("keeps the one-open-claim rule when the turn is not steerable or nothing is held", () => {
        for (const foregroundState of ["ready", "active_unsteerable"]) {
            expect(selectDeliveringClaimToRejoin({
                delivering: [steerA],
                heldSteerClaimLocalIds: ["a"],
                foregroundState,
            })).toEqual({ rejoin: steerA, heldSteerInFlight: false });
        }
        expect(selectDeliveringClaimToRejoin({
            delivering: [steerA],
            heldSteerClaimLocalIds: [],
            foregroundState: "active_steerable",
        }).rejoin).toBe(steerA);
        expect(selectDeliveringClaimToRejoin({
            delivering: [],
            heldSteerClaimLocalIds: ["a"],
            foregroundState: "active_steerable",
        })).toEqual({ rejoin: null, heldSteerInFlight: false });
    });
});

describe("readHeldSteerClaimLocalIds", () => {
    it("keeps unique non-empty strings and drops everything else", () => {
        expect(readHeldSteerClaimLocalIds(["a", " a ", "", 3, null, "b"])).toEqual(["a", "b"]);
        expect(readHeldSteerClaimLocalIds("a")).toEqual([]);
        expect(readHeldSteerClaimLocalIds(undefined)).toEqual([]);
    });

    it("caps the list", () => {
        const ids = Array.from({ length: 100 }, (_, i) => `id-${i}`);
        expect(readHeldSteerClaimLocalIds(ids)).toHaveLength(64);
    });
});
