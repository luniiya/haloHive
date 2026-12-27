import { describe, expect, it } from "vitest";

import { RpcCallError } from "@/api/socket";
import { rpcProblem, sendFailureDetail } from "./rpcProblemModel";

describe("rpcProblem", () => {
    it("names the usual reasons", () => {
        expect(rpcProblem(new RpcCallError("offline", "offline"))).toBe("problemNoConnection");
        expect(rpcProblem(new RpcCallError("RPC method not available", "RPC_METHOD_NOT_AVAILABLE"))).toBe("problemMachineOffline");
        expect(rpcProblem(new Error("operation has timed out"))).toBe("problemTimeout");
        expect(rpcProblem(new RpcCallError("ENOENT: no such file or directory, stat '/x.png'"))).toBe("problemFileGone");
        expect(rpcProblem(new RpcCallError("File is too large to read"))).toBe("problemTooLarge");
    });

    it("returns null when it does not know", () => {
        expect(rpcProblem(new RpcCallError("fatal: not a git repository"))).toBe(null);
        expect(rpcProblem(null)).toBe(null);
    });
});

describe("sendFailureDetail", () => {
    it("maps known reasons, keeps unknown messages, hides empty", () => {
        expect(sendFailureDetail("offline")).toEqual({ key: "problemNoConnection" });
        expect(sendFailureDetail("Upload chunk failed")).toEqual({ raw: "Upload chunk failed" });
        expect(sendFailureDetail(undefined)).toBeNull();
    });
});
