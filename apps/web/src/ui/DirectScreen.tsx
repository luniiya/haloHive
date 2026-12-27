import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";

import { locale, t } from "@/i18n";
import { DIRECT_PROVIDERS, candidatePath, candidateTitle, type DirectCandidate } from "@/sessions/directModel";
import { machineList, shortenHome } from "@/sessions/newSessionModel";
import { relativeTime } from "@/sessions/sessionModel";
import { directCandidates, linkDirect, loadMachines, useStore } from "@/store/store";
import { IconBack } from "./icons";
import { SearchField } from "./SearchField";
import { useNow } from "./Shell";

/** Open a Claude/Codex/… session that was started outside haloHive on one of your machines. */
export function DirectScreen() {
    const rows = useStore((s) => s.machines);
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [machineId, setMachineId] = useState("");
    const [providerId, setProviderId] = useState(DIRECT_PROVIDERS[0]!.id);
    const [query, setQuery] = useState("");
    const [search, setSearch] = useState("");
    const [list, setList] = useState<DirectCandidate[] | null>(null);
    const [cursor, setCursor] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [opening, setOpening] = useState<string | null>(null);
    const navigate = useNavigate();
    const now = useNow(60_000);

    useEffect(() => void loadMachines().catch(() => undefined), []);
    useEffect(() => {
        if (!machineId && machines.length) setMachineId((machines.find((m) => m.online) ?? machines[0]!).id);
    }, [machines, machineId]);

    const machine = machines.find((m) => m.id === machineId);
    const provider = DIRECT_PROVIDERS.find((p) => p.id === providerId)!;

    const fetchPage = async (after?: string) => {
        if (!machine?.online) return;
        setError(null);
        try {
            const page = await directCandidates(machine.id, provider, { search, cursor: after });
            setList((l) => [...(after ? (l ?? []) : []), ...page.candidates.filter((c) => !c.archived)]);
            setCursor(page.nextCursor ?? null);
        } catch (e) {
            setList((l) => (after ? l : []));
            setError(e instanceof Error && e.message !== "offline" ? e.message : t("errGeneric"));
        }
    };

    useEffect(() => {
        setList(null);
        setCursor(null);
        void fetchPage();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [machine?.id, machine?.online, providerId, search]);

    const open = async (c: DirectCandidate) => {
        if (!machine) return;
        setOpening(c.remoteSessionId);
        setError(null);
        try {
            navigate(`/s/${await linkDirect(machine.id, provider, c)}`);
        } catch (e) {
            setError(e instanceof Error && e.message !== "offline" ? e.message : t("directOpenFailed"));
            setOpening(null);
        }
    };

    return (
        <>
            <header className="session-head">
                <Link to="/new" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column new-session">
                    <h1>{t("openExisting")}</h1>
                    <p className="field-note">{t("openExistingHint")}</p>

                    {rows && machines.length === 0 && <p className="field-note">{t("noMachinesHint")}</p>}
                    {machines.length > 0 && (
                        <div className="field">
                            <span>{t("machine")}</span>
                            <div className="choice-row" role="radiogroup" aria-label={t("machine")}>
                                {machines.map((m) => (
                                    <button key={m.id} type="button" role="radio" aria-checked={m.id === machineId} className="choice" onClick={() => setMachineId(m.id)} data-testid={`machine-${m.id}`}>
                                        <span className="dot" data-status={m.online ? "online" : "offline"} />
                                        {m.host}
                                    </button>
                                ))}
                            </div>
                            {machine && !machine.online && <p className="field-note">{t("machineOffline")}</p>}
                        </div>
                    )}

                    <div className="field">
                        <span>{t("agent")}</span>
                        <div className="choice-row" role="radiogroup" aria-label={t("agent")}>
                            {DIRECT_PROVIDERS.map((p) => (
                                <button key={p.id} type="button" role="radio" aria-checked={p.id === providerId} className="choice" onClick={() => setProviderId(p.id)} data-testid={`provider-${p.id}`}>
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <SearchField value={query} onChange={setQuery} placeholder={t("searchSessions")} testId="direct-search" className="direct-search" bottom onSubmit={() => setSearch(query)} />

                    {error && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}
                    {machine?.online && list === null && !error && <p className="field-note">{t("loading")}</p>}
                    {list?.length === 0 && !error && <p className="field-note">{search ? t("noMatches") : t("directNone")}</p>}
                    {list && list.length > 0 && (
                        <div className="direct-list" data-testid="direct-list">
                            {list.map((c) => {
                                const path = candidatePath(c);
                                return (
                                    <button key={c.remoteSessionId} className="session-item direct-item" disabled={opening !== null} onClick={() => void open(c)} data-testid={`direct-${c.remoteSessionId}`}>
                                        <span className="dot" data-status={c.activity === "running" ? "working" : c.activity === "active_recently" ? "online" : "offline"} />
                                        <span className="title">{candidateTitle(c) ?? c.remoteSessionId.slice(0, 12)}</span>
                                        <span className="when">{opening === c.remoteSessionId ? t("opening") : relativeTime(c.updatedAtMs, now, locale)}</span>
                                        <span className="meta">{path ? shortenHome(path, machine?.homeDir ?? null) : c.remoteSessionId}</span>
                                    </button>
                                );
                            })}
                            {cursor && (
                                <button className="btn" onClick={() => void fetchPage(cursor)}>
                                    {t("loadMore")}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
