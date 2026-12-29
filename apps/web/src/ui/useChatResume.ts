import { useEffect, useState } from "react";
import { candidatePath, DIRECT_PROVIDERS, type DirectProvider, type DirectLink } from "@/sessions/directModel";
import { enabledAgents } from "@/sessions/providerSettingsModel";
import type { SessionMetadata } from "@/sessions/sessionModel";
import { useAccountSettings } from "@/store/accountSettings";
import { detectAgents, directCandidates } from "@/store/store";
import { KNOWN_AGENTS } from "./NewSessionScreen";

export function useChatAgents(machineId: string | undefined, previous: string | undefined) {
    const { settings } = useAccountSettings(!!machineId);
    const [found, setFound] = useState<string[] | null>(null);
    const [choice, choose] = useState("");
    useEffect(() => {
        if (!machineId) return;
        let live = true;
        setFound(null);
        void detectAgents(machineId).then((ids) => {
            if (live) setFound(ids);
        });
        return () => { live = false; };
    }, [machineId]);
    const fallback = new Set([...KNOWN_AGENTS, "kimi", "agy"]);
    const agents = enabledAgents(settings ?? {}, found?.length ? found : [...fallback]);
    const selected = [choice, previous].find((a) => a && agents.includes(a)) ?? agents[0];
    return { selected, agents, choose, detecting: !!machineId && found === null };
}

// lmchatty imports have a folder and title but no provider session ID or messages.
export function useImportedHistory(meta: SessionMetadata, empty: boolean) {
    const { path, machineId, flavor, agentId } = meta;
    const providerId = agentId ?? flavor;
    const [history, setHistory] = useState<DirectLink | null | undefined>();
    useEffect(() => {
        if (!empty || !path || !machineId) return;
        let live = true;
        const lookup = async (provider: DirectProvider) => {
            const folder = path.replaceAll("\\", "/").replace(/\/+$/, "");
            // Claude indexes project IDs with separators escaped. Search by the legacy folder ID.
            const search = provider.id === "claude" ? folder.match(/\/([a-f0-9]{8})(?:\/|$)/i)?.[1] : undefined;
            let cursor: string | undefined;
            const seen = new Set<string>();
            do {
                const page = await directCandidates(machineId, provider, { search, cursor });
                const match = page.candidates.find((c) => candidatePath(c)?.replaceAll("\\", "/").replace(/\/+$/, "") === folder);
                if (match) return { machineId, providerId: provider.id, source: provider.source, remoteSessionId: match.remoteSessionId };
                cursor = page.nextCursor ?? undefined;
                if (!cursor || seen.has(cursor)) break;
                seen.add(cursor);
            } while (live);
            return null;
        };
        // Some legacy rows have no engine. In that case check each supported source.
        const providers = DIRECT_PROVIDERS.filter((p) => !providerId || p.id === providerId);
        setHistory(undefined);
        void Promise.all(providers.map((p) => lookup(p).catch(() => null))).then((results) => {
            if (live) setHistory(results.find((r) => r !== null) ?? null);
        });
        return () => { live = false; };
    }, [empty, path, machineId, providerId]);
    return empty && (!history || history.machineId === machineId) ? history : undefined;
}
