// Who is in the office, saved to the account so the public Hive and your other devices see the same agents.

import { api, ApiError } from "@/api/http";
import { parseAgents, type Agent } from "./agentsModel";

const KEY = "hive-agents";

type Row = { value: string; version: number };

const encode = (v: string) => btoa(Array.from(new TextEncoder().encode(v), (b) => String.fromCharCode(b)).join(""));
const decode = (v: string) => new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0)));

const read = () =>
    api<Row | null>(`/v1/kv/${KEY}`).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
    });

/** Changes when someone arrives, leaves, moves or switches task; not just because time passed. */
export const poolSignature = (agents: readonly Agent[]) => JSON.stringify(agents.map((a) => [a.id, a.harness, a.sessionId, a.lastSessionId, a.seatId, a.look, a.sessionId ? null : a.lastWorkedAt]));

/** Null when nothing is saved yet or it cannot be read: the caller keeps what it has. */
export async function loadPool(): Promise<Agent[] | null> {
    const row = await read().catch(() => null);
    if (!row?.value) return null;
    const raw = decode(row.value);
    const agents = parseAgents(raw);
    return agents.length || raw === "[]" ? agents : null;
}

let queue: Promise<unknown> = Promise.resolve();

/** Saves one after another, each over the version that is there now (the latest office wins). Failures are dropped. */
export function savePool(agents: readonly Agent[]): Promise<unknown> {
    const value = encode(JSON.stringify(agents));
    queue = queue
        .then(async () => {
            const row = await read();
            await api("/v1/kv", { body: { mutations: [{ key: KEY, value, version: row?.version ?? -1 }] } });
        })
        .catch(() => undefined);
    return queue;
}
