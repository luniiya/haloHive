import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { t } from "@/i18n";
import { PERMISSION_MODES, type PermissionMode } from "@/sessions/controlsModel";
import { probedModels, probeModelsRequest, expandHome, machineList, recentFolders, shortenHome } from "@/sessions/newSessionModel";
import { profileChoices, sessionEnv } from "@/sessions/profilesModel";
import { enabledAgents } from "@/sessions/providerSettingsModel";
import { defaultPermissionMode } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { machineCall, detectAgents, loadMachines, spawnSession, useStore } from "@/store/store";
import { ModelPicker } from "./ModelPicker";
import { Dialog } from "./Dialog";
import { IconBack } from "./icons";
import { modeLabel } from "./SessionControls";

const LAST_KEY = "halohive.newSession";
type Last = { machineId?: string; folder?: string; agent?: string; profiles?: Record<string, string> };
/** What the last session started with (machine, folder, agent, profile per agent). */
export const readLast = (): Last => {
    try {
        return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Last;
    } catch {
        return {};
    }
};

const AGENT_NAMES: Record<string, string> = { claude: "Claude", codex: "Codex", gemini: "Gemini", opencode: "OpenCode", cursor: "Cursor", copilot: "Copilot", qwen: "Qwen" };
export const KNOWN_AGENTS = Object.keys(AGENT_NAMES);
export const agentName = (id: string) => AGENT_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

/** Start an agent in a folder on one of your machines. */
export function NewSessionScreen() {
    const navigate = useNavigate();
    const rows = useStore((s) => s.machines);
    const sessions = useStore((s) => s.sessions);
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [params] = useSearchParams();
    const last = useMemo(() => {
        const l = readLast();
        const machine = params.get("machine");
        if (!machine) return l;
        return { ...l, machineId: machine, folder: params.get("folder") ?? "", agent: params.get("agent") || l.agent };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const [loadFailed, setLoadFailed] = useState(false);
    const [machineId, setMachineId] = useState<string>("");
    const [folder, setFolder] = useState(last.folder ?? "");
    const [agents, setAgents] = useState<string[] | null>(null);
    const [agent, setAgent] = useState(last.agent ?? "claude");
    const { settings } = useAccountSettings();
    // the agent's default from settings until the mode is picked here by hand
    const [pickedMode, setPickedMode] = useState<PermissionMode | null>(null);
    const mode = pickedMode ?? defaultPermissionMode(settings ?? {}, agent);
    // profile per agent: the one picked here, else the last one used, else the first
    const [pickedProfiles, setPickedProfiles] = useState<Record<string, string>>(last.profiles ?? {});
    const profiles = profileChoices(settings ?? {}, agent);
    const profile = profiles.find((p) => p.id === pickedProfiles[agent]) ?? profiles[0] ?? null;
    const profileEnv = profile && !profile.machineLogin ? sessionEnv(settings ?? {}, profile) : null;
    const [prompt, setPrompt] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmFolder, setConfirmFolder] = useState<string | null>(null);

    useEffect(() => {
        loadMachines().catch(() => setLoadFailed(true));
    }, []);

    // pick the last-used machine if it is online, else the first online one
    useEffect(() => {
        if (machineId || machines.length === 0) return;
        const lastOne = machines.find((m) => m.id === last.machineId && (m.online || params.has("machine")));
        setMachineId((lastOne ?? machines.find((m) => m.online) ?? machines[0]!).id);
    }, [machines, machineId, last.machineId]);

    const machine = machines.find((m) => m.id === machineId);
    const folders = useMemo(() => (machineId ? recentFolders(Object.values(sessions), machineId) : []), [sessions, machineId]);

    useEffect(() => {
        if (!machine?.online) return setAgents(null);
        let live = true;
        setAgents(null);
        void detectAgents(machine.id).then((found) => {
            if (!live) return;
            setAgents(found);
            if (found.length && !found.includes(agent)) setAgent(found[0]!);
        });
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [machine?.id, machine?.online]);

    // only agents switched on in settings are offered
    const agentChoices = enabledAgents(settings ?? {}, agents && agents.length ? agents : [agent]);
    useEffect(() => {
        if (agentChoices.length && !agentChoices.includes(agent)) setAgent(agentChoices[0]!);
    }, [agentChoices, agent]);
    const directory = machine ? expandHome(folder, machine.homeDir) : "";
    const profileId = profileEnv ? profile?.id : undefined;
    const scope = JSON.stringify([machineId, agent, directory, profileId]);
    const [catalog, setCatalog] = useState<(NonNullable<ReturnType<typeof probedModels>> & { scope: string; modelId: string | null })>();
    const current = catalog?.scope === scope ? catalog : undefined;
    useEffect(() => {
        if (!machine?.online || !agents?.includes(agent)) return;
        let live = true;
        const timer = window.setTimeout(async () => {
            const response = await machineCall(machineId, "capabilities.invoke", probeModelsRequest(agent, directory, profileId), 30_000).catch(() => null);
            const result = probedModels(response);
            if (live) setCatalog(result ? { scope, ...result, modelId: null } : undefined);
        }, 300);
        return () => {
            live = false;
            window.clearTimeout(timer);
        };
    }, [machine?.online, machineId, agents, agent, directory, profileId, scope]);

    const canStart = Boolean(machine?.online && agentChoices.includes(agent) && directory.startsWith("/") && !busy);

    const start = async (approveNewDirectory: boolean) => {
        if (!machine || !canStart) return;
        setBusy(true);
        setError(null);
        setConfirmFolder(null);
        const text = prompt.trim();
        try {
            const outcome = await spawnSession(machine.id, {
                directory,
                agentId: agent,
                modelId: current?.modelId,
                permissionMode: mode,
                approveNewDirectory,
                nonce: crypto.randomUUID(),
                firstInput: text ? { text, localId: crypto.randomUUID(), meta: { sentFrom: "web", source: "ui", permissionMode: mode } } : null,
                now: Date.now(),
                profile: profile && profileEnv ? { id: profile.id, env: profileEnv.env } : null,
            });
            if (outcome.kind === "started") {
                localStorage.setItem(LAST_KEY, JSON.stringify({ machineId: machine.id, folder, agent, profiles: profile ? { ...last.profiles, [agent]: profile.id } : last.profiles } satisfies Last));
                navigate(`/s/${outcome.sessionId}`);
                return;
            }
            if (outcome.kind === "confirm-folder") setConfirmFolder(outcome.directory);
            else setError(outcome.message || t("startFailed"));
        } catch (e) {
            setError(e instanceof Error && e.message && e.message !== "offline" ? e.message : t("startFailed"));
        } finally {
            setBusy(false);
        }
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void start(false);
    };

    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <form className="column new-session" onSubmit={submit}>
                    <div className="title-row">
                        <h1>{t("newSession")}</h1>
                        <Link to="/direct" className="btn btn-small" data-testid="open-existing">
                            {t("openExisting")}
                        </Link>
                    </div>

                    {loadFailed && <p className="error">{t("errGeneric")}</p>}
                    {rows && machines.length === 0 && (
                        <div className="setting">
                            <div className="text">
                                <div className="label">{t("noMachines")}</div>
                                <div className="desc">{t("noMachinesHint")}</div>
                            </div>
                        </div>
                    )}

                    {machines.length > 0 && (
                        <>
                            <div className="field">
                                <span>{t("machine")}</span>
                                <div className="choice-row" role="radiogroup" aria-label={t("machine")}>
                                    {machines.map((m) => (
                                        <button
                                            key={m.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={m.id === machineId}
                                            className="choice"
                                            data-testid={`machine-${m.id}`}
                                            onClick={() => setMachineId(m.id)}
                                        >
                                            <span className="dot" data-status={m.online ? "online" : "offline"} />
                                            {m.host}
                                        </button>
                                    ))}
                                </div>
                                {machine && !machine.online && <p className="field-note">{t("machineOffline")}</p>}
                            </div>

                            <label className="field">
                                <span>{t("folder")}</span>
                                <input
                                    className="input mono-input"
                                    data-testid="folder"
                                    value={folder}
                                    placeholder={machine?.homeDir ? "~/project" : "/path/to/project"}
                                    onChange={(e) => setFolder(e.target.value)}
                                    autoCapitalize="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                />
                            </label>
                            {folders.length > 0 && (
                                <div className="choice-row folders" aria-label={t("recentFolders")}>
                                    {folders.map((f) => {
                                        const short = shortenHome(f, machine?.homeDir ?? null);
                                        return (
                                            <button key={f} type="button" className="choice mono" aria-pressed={directory === f} onClick={() => setFolder(short)}>
                                                {short}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="field">
                                <span>{t("agent")}</span>
                                <div className="choice-row" role="radiogroup" aria-label={t("agent")}>
                                    {agentChoices.map((a) => (
                                        <button key={a} type="button" role="radio" aria-checked={a === agent} className="choice" data-testid={`agent-${a}`} onClick={() => setAgent(a)}>
                                            {agentName(a)}
                                        </button>
                                    ))}
                                    {machine?.online && agents === null && <span className="field-note">{t("detectingAgents")}</span>}
                                </div>
                            </div>

                            {profiles.length > 1 && (
                                <label className="field">
                                    <span>{t("profile")}</span>
                                    <select className="input" value={profile?.id ?? ""} onChange={(e) => setPickedProfiles((p) => ({ ...p, [agent]: e.target.value }))} data-testid="profile">
                                        {profiles.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    </select>
                                    {profileEnv && profileEnv.fromMachine.length > 0 && <p className="field-note">{t("profileFromMachine").replace("{names}", profileEnv.fromMachine.join(", "))}</p>}
                                </label>
                            )}

                            {current && (
                                <div className="field">
                                    <span>{t("model")}</span>
                                    <ModelPicker
                                        modal
                                        agent={agent}
                                        models={current.models}
                                        supportsFreeform={current.supportsFreeform}
                                        modelId={current.modelId}
                                        disabled={busy}
                                        onPick={(modelId) => setCatalog({ ...current, modelId })}
                                    />
                                </div>
                            )}

                            <label className="field">
                                <span>{t("permissionMode")}</span>
                                <select className="input" value={mode} onChange={(e) => setPickedMode(e.target.value as PermissionMode)} data-testid="mode">
                                    {PERMISSION_MODES.map((m) => (
                                        <option key={m} value={m}>
                                            {modeLabel(m)}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="field">
                                <span>{t("firstMessage")}</span>
                                <textarea className="input textarea" rows={4} value={prompt} placeholder={t("firstMessageHint")} onChange={(e) => setPrompt(e.target.value)} data-testid="prompt" />
                            </label>

                            {error && (
                                <p className="error" role="alert">
                                    {error}
                                </p>
                            )}
                            <div className="form-actions">
                                <button className="btn btn-primary" type="submit" disabled={!canStart} data-testid="start">
                                    {busy ? t("starting") : t("startSession")}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>
            {confirmFolder && (
                <Dialog title={t("createFolder")} onClose={() => setConfirmFolder(null)} testId="confirm-folder">
                    <p className="dialog-text">{t("createFolderHint")}</p>
                    <code className="mono info-copy">{shortenHome(confirmFolder, machine?.homeDir ?? null)}</code>
                    <div className="dialog-actions">
                        <button className="btn" onClick={() => setConfirmFolder(null)}>
                            {t("cancel")}
                        </button>
                        <button className="btn btn-primary" data-testid="confirm" onClick={() => void start(true)}>
                            {t("createAndStart")}
                        </button>
                    </div>
                </Dialog>
            )}
        </>
    );
}
