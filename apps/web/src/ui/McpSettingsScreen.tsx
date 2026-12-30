import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";

import type { AccountSettings } from "@/api/settings";
import { t, type MessageKey } from "@/i18n";
import {
    bindingState,
    draftOfServer,
    draftProblem,
    folderBindings,
    isAbsolutePath,
    mcpSettings,
    newMcpId,
    secretKeys,
    serverFromDraft,
    serverReach,
    TRANSPORTS,
    withBinding,
    withServerBindings,
    withServerDeleted,
    withServerSaved,
    withStrictMode,
    type BindingTarget,
    type DraftProblem,
    type McpServer,
    type ServerDraft,
    type Transport,
} from "@/sessions/mcpSettingsModel";
import { machineList, type MachineInfo } from "@/sessions/newSessionModel";
import { useAccountSettings } from "@/store/accountSettings";
import { Dialog } from "./Dialog";
import { IconBack, IconChevron } from "./icons";
import { useMachines } from "./MachinesScreen";
import { SwitchSetting } from "./SettingControls";
import { Select } from "./Select";

const TRANSPORT_LABEL = { stdio: "mcpStdio", http: "mcpHttp", sse: "mcpSse" } as const satisfies Record<Transport, MessageKey>;

const PROBLEM_LABEL: Record<DraftProblem, MessageKey> = {
    nameInvalid: "mcpErrNameInvalid",
    nameReserved: "mcpErrNameReserved",
    nameTaken: "mcpErrNameTaken",
    commandMissing: "mcpErrCommand",
    urlMissing: "mcpErrUrl",
    headerInvalid: "mcpErrHeader",
    envInvalid: "mcpErrEnv",
};

function serverSummary(s: AccountSettings, server: McpServer): string {
    const reach = serverReach(s, server.id);
    const where = reach.kind === "everywhere" ? t("mcpEverywhere") : reach.kind === "some" ? t("mcpSomePlaces") : t("mcpNowhere");
    return [t(TRANSPORT_LABEL[server.transport] ?? "mcpStdio"), where].join(" · ");
}

/** MCP servers coding agents can use, and where each one is turned on. */
export function McpSettingsScreen() {
    const { settings, error, save } = useAccountSettings();
    const { rows } = useMachines();
    const machines = useMemo(() => machineList(rows ?? []), [rows]);
    const loaded = settings !== null;
    const s = settings ?? {};
    const { servers, strictMode } = mcpSettings(s);
    // null: closed; "new" or a server id
    const [editing, setEditing] = useState<string | null>(null);
    const editingServer = editing && editing !== "new" ? (servers.find((x) => x.id === editing) ?? null) : null;

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("mcpServers")}</h1>
                    <section className="settings-section">
                        <p className="dialog-hint">{t("mcpServersHint")}</p>
                        {servers.length === 0 && <p className="dialog-hint">{t("mcpNoServers")}</p>}
                        {servers.map((server) => (
                            <button key={server.id} type="button" className="setting setting-link" onClick={() => setEditing(server.id)} disabled={!loaded} data-testid={`mcp-server-${server.name}`}>
                                <div className="text">
                                    <div className="label">{server.title || server.name}</div>
                                    <div className="desc">{serverSummary(s, server)}</div>
                                </div>
                                <IconChevron />
                            </button>
                        ))}
                        <div>
                            <button type="button" className="btn" onClick={() => setEditing("new")} disabled={!loaded} data-testid="mcp-add">
                                {t("mcpAddServer")}
                            </button>
                        </div>
                    </section>
                    <section className="settings-section">
                        <SwitchSetting
                            label={t("mcpStrict")}
                            hint={t("mcpStrictHint")}
                            checked={strictMode}
                            disabled={!loaded}
                            onChange={(v) => void save((x) => withStrictMode(x, v))}
                            testId="mcp-strict"
                        />
                    </section>
                    {error && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
            {editing && (
                <ServerDialog
                    settings={s}
                    server={editingServer}
                    machines={machines}
                    onClose={() => setEditing(null)}
                    onSave={(server, places) => {
                        void save((x) => withServerBindings(withServerSaved(x, server), server.id, places));
                        setEditing(null);
                    }}
                    onDelete={
                        editingServer
                            ? () => {
                                  void save((x) => withServerDeleted(x, editingServer.id));
                                  setEditing(null);
                              }
                            : undefined
                    }
                />
            )}
        </>
    );
}

type Tri = "inherit" | "on" | "off";
const triOf = (v: boolean | null): Tri => (v === null ? "inherit" : v ? "on" : "off");
const boolOf = (v: Tri) => (v === "inherit" ? null : v === "on");

function ServerDialog({
    settings,
    server,
    machines,
    onClose,
    onSave,
    onDelete,
}: {
    settings: AccountSettings;
    server: McpServer | null;
    machines: MachineInfo[];
    onClose: () => void;
    onSave: (server: McpServer, places: AccountSettings) => void;
    onDelete?: () => void;
}) {
    const [id] = useState(() => server?.id ?? newMcpId("srv"));
    const [d, setD] = useState<ServerDraft>(() => draftOfServer(server));
    // Places are edited on a copy of the settings and saved with the server.
    const [places, setPlaces] = useState<AccountSettings>(settings);
    const [folderMachine, setFolderMachine] = useState(machines[0]?.id ?? "");
    const [folderPath, setFolderPath] = useState("");
    const [tried, setTried] = useState(false);
    const set = <K extends keyof ServerDraft>(k: K, v: ServerDraft[K]) => setD((p) => ({ ...p, [k]: v }));
    const place = (target: BindingTarget, v: boolean | null) => setPlaces((p) => withBinding(p, id, target, v, Date.now(), () => newMcpId("bind")));

    const problem = draftProblem(d, mcpSettings(settings).servers, server?.id ?? null);
    const kept = [...secretKeys(server?.env), ...(d.transport === "stdio" ? [] : secretKeys(server?.remote?.headers))];
    const folders = folderBindings(places, id);
    const machineName = (mid: string) => machines.find((m) => m.id === mid)?.host ?? mid.slice(0, 8);
    const folderOk = folderMachine !== "" && isAbsolutePath(folderPath.trim());

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (!problem) onSave(serverFromDraft(id, d, server, Date.now()), places);
    };

    return (
        <Dialog title={t(server ? "mcpEditServer" : "mcpNewServer")} onClose={onClose} testId="mcp-dialog">
            <form className="dialog-form" onSubmit={submit} noValidate>
                <label className="field-label" htmlFor="mcp-name">
                    {t("mcpName")}
                </label>
                <input id="mcp-name" className="input" autoFocus value={d.name} maxLength={64} autoCapitalize="off" spellCheck={false} onChange={(e) => set("name", e.target.value)} data-testid="mcp-name" />
                <p className="dialog-hint">{t("mcpNameHint")}</p>
                <label className="field-label" htmlFor="mcp-title">
                    {t("mcpTitle")}
                </label>
                <input id="mcp-title" className="input" value={d.title} maxLength={120} onChange={(e) => set("title", e.target.value)} data-testid="mcp-title" />
                <label className="field-label" htmlFor="mcp-desc">
                    {t("mcpDescription")}
                </label>
                <input id="mcp-desc" className="input" value={d.description} maxLength={400} onChange={(e) => set("description", e.target.value)} data-testid="mcp-desc" />
                <label className="field-label" htmlFor="mcp-transport">
                    {t("mcpTransport")}
                </label>
                <Select
                    id="mcp-transport"
                    className="input"
                    value={d.transport}
                    options={TRANSPORTS.map((x) => ({ value: x, label: t(TRANSPORT_LABEL[x]) }))}
                    onChange={(x) => set("transport", x)}
                    testId="mcp-transport"
                />
                {d.transport === "stdio" ? (
                    <>
                        <label className="field-label" htmlFor="mcp-command">
                            {t("mcpCommand")}
                        </label>
                        <input id="mcp-command" className="input mono-input" value={d.command} spellCheck={false} onChange={(e) => set("command", e.target.value)} placeholder="npx" data-testid="mcp-command" />
                        <label className="field-label" htmlFor="mcp-args">
                            {t("mcpArgs")}
                        </label>
                        <textarea id="mcp-args" className="input textarea mono-input" rows={3} value={d.args} spellCheck={false} onChange={(e) => set("args", e.target.value)} data-testid="mcp-args" />
                    </>
                ) : (
                    <>
                        <label className="field-label" htmlFor="mcp-url">
                            {t("mcpUrl")}
                        </label>
                        <input id="mcp-url" className="input mono-input" type="url" value={d.url} spellCheck={false} onChange={(e) => set("url", e.target.value)} placeholder="https://" data-testid="mcp-url" />
                        <label className="field-label" htmlFor="mcp-headers">
                            {t("mcpHeaders")}
                        </label>
                        <textarea id="mcp-headers" className="input textarea mono-input" rows={2} value={d.headers} spellCheck={false} onChange={(e) => set("headers", e.target.value)} data-testid="mcp-headers" />
                    </>
                )}
                <label className="field-label" htmlFor="mcp-env">
                    {t("mcpEnv")}
                </label>
                <textarea id="mcp-env" className="input textarea mono-input" rows={2} value={d.env} spellCheck={false} onChange={(e) => set("env", e.target.value)} data-testid="mcp-env" />
                {kept.length > 0 && <p className="dialog-hint">{`${t("mcpSecretsKept")} ${kept.join(", ")}`}</p>}

                <h3 className="field-label">{t("mcpWhere")}</h3>
                <SwitchSetting label={t("mcpAllMachines")} checked={bindingState(places, id, { t: "allMachines" }) === true} onChange={(v) => place({ t: "allMachines" }, v ? true : null)} testId="mcp-all" />
                {machines.map((m) => {
                    const target = { t: "machine", machineId: m.id } as const;
                    return (
                        <div className="setting" key={m.id}>
                            <div className="text">
                                <div className="label">{m.host}</div>
                            </div>
                            <Select<Tri>
                                className="input setting-select"
                                aria-label={m.host}
                                value={triOf(bindingState(places, id, target))}
                                options={[
                                    { value: "inherit", label: t("mcpInherit") },
                                    { value: "on", label: t("optOn") },
                                    { value: "off", label: t("optOff") },
                                ]}
                                onChange={(v) => place(target, boolOf(v))}
                                testId={`mcp-machine-${m.id}`}
                            />
                        </div>
                    );
                })}
                <p className="dialog-hint">{t("mcpFolderHint")}</p>
                {folders.map((b) => (
                    <div className="setting" key={b.id}>
                        <div className="text">
                            <div className="label mono">{b.target.workspaceRoot}</div>
                            <div className="desc">{`${machineName(b.target.machineId)} · ${t(b.enabled ? "optOn" : "optOff")}`}</div>
                        </div>
                        <button type="button" className="btn" onClick={() => place(b.target, !b.enabled)} data-testid={`mcp-folder-toggle-${b.id}`}>
                            {t(b.enabled ? "mcpTurnOff" : "mcpTurnOn")}
                        </button>
                        <button type="button" className="btn" onClick={() => place(b.target, null)} data-testid={`mcp-folder-remove-${b.id}`}>
                            {t("remove")}
                        </button>
                    </div>
                ))}
                {machines.length > 0 && (
                    <div className="mcp-folder-add">
                        <Select
                            className="input"
                            aria-label={t("machine")}
                            value={folderMachine}
                            options={machines.map((m) => ({ value: m.id, label: m.host }))}
                            onChange={setFolderMachine}
                            testId="mcp-folder-machine"
                        />
                        <input className="input mono-input" aria-label={t("folder")} value={folderPath} placeholder="/home/me/project" spellCheck={false} onChange={(e) => setFolderPath(e.target.value)} data-testid="mcp-folder-path" />
                        <button
                            type="button"
                            className="btn"
                            disabled={!folderOk}
                            onClick={() => {
                                place({ t: "workspace", machineId: folderMachine, workspaceRoot: folderPath.trim() }, true);
                                setFolderPath("");
                            }}
                            data-testid="mcp-folder-add"
                        >
                            {t("mcpAddFolder")}
                        </button>
                    </div>
                )}

                {tried && problem && (
                    <p className="error" role="alert" data-testid="mcp-problem">
                        {t(PROBLEM_LABEL[problem])}
                    </p>
                )}
                <div className="dialog-actions">
                    {onDelete && (
                        <button type="button" className="btn btn-danger" onClick={onDelete} data-testid="mcp-delete">
                            {t("delete")}
                        </button>
                    )}
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" data-testid="mcp-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
