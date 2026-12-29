import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";

import { t } from "@/i18n";
import { chatSpawnRequest, pickChatMachine } from "@/sessions/chatModel";
import { DEFAULT_WORKSPACE, pickWorkspace } from "@/sessions/chatWorkspacesModel";
import { machineList, probedModels, probeModelsRequest } from "@/sessions/newSessionModel";
import { profileChoices, sessionEnv } from "@/sessions/profilesModel";
import { enabledAgents } from "@/sessions/providerSettingsModel";
import { withSummary } from "@/sessions/sessionActionsModel";
import { defaultPermissionMode } from "@/sessions/settingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { detectAgents, ensureSession, loadMachines, machineCall, patchMetadata, setSidebarTab, spawnSession, useStore } from "@/store/store";
import { IconBack } from "./icons";
import { ModelPicker } from "./ModelPicker";
import { agentName, readLast as readLastSession } from "./NewSessionScreen";
import { useChatWorkspaces, WorkspacePicker } from "./WorkspacePicker";

const LAST_KEY = "halohive.newChat";
type Last = { machineId?: string; agent?: string; workspace?: string };
const readLast = (): Last => {
    try {
        return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Last;
    } catch {
        return {};
    }
};

/** Names the chat once its row is known; a failure leaves the folder name, which the agent's own title replaces later. */
async function nameChat(sid: string, title: string) {
    try {
        await ensureSession(sid);
        await patchMetadata(sid, (m) => withSummary(m, title, Date.now()));
    } catch {
        // the chat itself started; the title is a nicety
    }
}

/** Start a chat: pick a machine and an agent, the folder is made for you. */
export function NewChatScreen() {
    const navigate = useNavigate();
    const rows = useStore((s) => s.machines);
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const [last] = useState(readLast);
    const { settings } = useAccountSettings();

    const [loadFailed, setLoadFailed] = useState(false);
    const [machineId, setMachineId] = useState("");
    const [agents, setAgents] = useState<string[] | null>(null);
    const [agent, setAgent] = useState(last.agent ?? "claude");
    const [title, setTitle] = useState("");
    const workspaces = useChatWorkspaces();
    const [picked, setPicked] = useState<string | null>(null);
    // until the list is in, the last workspace used stands
    const workspace = picked ?? (workspaces.list ? pickWorkspace(workspaces.list, last.workspace) : (last.workspace ?? DEFAULT_WORKSPACE));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadMachines().catch(() => setLoadFailed(true));
    }, []);
    useEffect(() => {
        if (!machineId) setMachineId(pickChatMachine(machines, last.machineId)?.id ?? "");
    }, [machines, machineId, last.machineId]);

    const machine = machines.find((m) => m.id === machineId);
    const home = machine?.homeDir ?? null;

    useEffect(() => {
        if (!machine?.online) return setAgents(null);
        let live = true;
        setAgents(null);
        void detectAgents(machine.id).then((found) => {
            if (live) setAgents(found);
        });
        return () => {
            live = false;
        };
    }, [machine?.id, machine?.online]);

    // only agents switched on in settings are offered
    const agentChoices = enabledAgents(settings ?? {}, agents && agents.length ? agents : [agent]);
    useEffect(() => {
        if (agentChoices.length && !agentChoices.includes(agent)) setAgent(agentChoices[0]!);
    }, [agentChoices, agent]);

    // the profile the last session with this agent used, else its first one
    const profiles = profileChoices(settings ?? {}, agent);
    const profile = profiles.find((p) => p.id === readLastSession().profiles?.[agent]) ?? profiles[0] ?? null;
    const profileEnv = profile && !profile.machineLogin ? sessionEnv(settings ?? {}, profile) : null;
    const profileId = profileEnv ? profile?.id : undefined;

    const scope = JSON.stringify([machineId, agent, profileId]);
    const [catalog, setCatalog] = useState<NonNullable<ReturnType<typeof probedModels>> & { scope: string; modelId: string | null }>();
    const current = catalog?.scope === scope ? catalog : undefined;
    useEffect(() => {
        if (!machine?.online || !home || !agents?.includes(agent)) return;
        let live = true;
        void machineCall(machineId, "capabilities.invoke", probeModelsRequest(agent, home, profileId), 30_000)
            .catch(() => null)
            .then((response) => {
                const result = probedModels(response);
                if (live) setCatalog(result ? { scope, ...result, modelId: null } : undefined);
            });
        return () => {
            live = false;
        };
    }, [machine?.online, machineId, home, agents, agent, profileId, scope]);

    const canStart = Boolean(machine?.online && home && agentChoices.includes(agent) && !busy);

    const start = async (e: FormEvent) => {
        e.preventDefault();
        if (!machine || !home || !canStart) return;
        setBusy(true);
        setError(null);
        try {
            const outcome = await spawnSession(
                machine.id,
                chatSpawnRequest({
                    homeDir: home,
                    workspace,
                    agentId: agent,
                    modelId: current?.modelId,
                    permissionMode: defaultPermissionMode(settings ?? {}, agent),
                    profile: profile && profileEnv ? { id: profile.id, env: profileEnv.env } : null,
                    now: Date.now(),
                    nonce: crypto.randomUUID(),
                }),
            );
            if (outcome.kind === "started") {
                localStorage.setItem(LAST_KEY, JSON.stringify({ machineId: machine.id, agent, workspace } satisfies Last));
                setSidebarTab("chats");
                if (title.trim()) void nameChat(outcome.sessionId, title);
                navigate(`/s/${outcome.sessionId}`);
                return;
            }
            setError((outcome.kind === "error" && outcome.message) || t("startFailed"));
        } catch (err) {
            setError(err instanceof Error && err.message && err.message !== "offline" ? err.message : t("startFailed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <header className="session-head">
                <Link to="/" className="icon-btn mobile-only" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <form className="column new-session new-chat" onSubmit={(e) => void start(e)} data-testid="new-chat-form">
                    <div className="title-row">
                        <h1>{t("newChat")}</h1>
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
                                        <button key={m.id} type="button" role="radio" aria-checked={m.id === machineId} className="choice" data-testid={`machine-${m.id}`} onClick={() => setMachineId(m.id)}>
                                            <span className="dot" data-status={m.online ? "online" : "offline"} />
                                            {m.host}
                                        </button>
                                    ))}
                                </div>
                                {machine && !machine.online && <p className="field-note">{t("machineOffline")}</p>}
                                {machine?.online && !home && <p className="field-note" data-testid="chat-no-home">{t("chatNeedsHome")}</p>}
                            </div>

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

                            <div className="field">
                                <span>{t("workspace")}</span>
                                <WorkspacePicker workspaces={workspaces.list ?? []} value={workspace} onPick={setPicked} onCreated={workspaces.add} disabled={busy} />
                            </div>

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
                                <span>{t("chatTitle")}</span>
                                <input className="input" value={title} maxLength={200} placeholder={t("chatTitleHint")} onChange={(e) => setTitle(e.target.value)} data-testid="chat-title" />
                            </label>

                            {error && (
                                <p className="error" role="alert">
                                    {error}
                                </p>
                            )}
                            <div className="form-actions">
                                <button className="btn btn-primary" type="submit" disabled={!canStart} data-testid="start-chat">
                                    {busy ? t("starting") : t("startChat")}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>
        </>
    );
}
