import { api } from "./http";

/** A machine running the hh daemon. `metadata`/`daemonState` are base64 of `{t:"plain", v}` here. */
export type MachineRow = {
    id: string;
    metadata: string | null;
    metadataVersion: number;
    daemonState: string | null;
    daemonStateVersion?: number;
    active: boolean;
    activeAt: number;
    revokedAt: number | null;
    replacedByMachineId: string | null;
};

export const machinesApi = {
    list: () => api<MachineRow[]>("/v1/machines"),
    /** Removes the machine from the account; its daemon can no longer connect. */
    revoke: (id: string) => api<unknown>(`/v1/machines/${encodeURIComponent(id)}/revoke`, { body: {} }),
};
