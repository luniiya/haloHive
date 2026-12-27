import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import type { AccountSettings } from "@/api/settings";
import { t, type MessageKey } from "@/i18n";
import {
    allProfiles,
    draftOf,
    keyFor,
    KEY_KINDS,
    parseDraft,
    profileEnabled,
    savedKeys,
    withKeyDeleted,
    withKeyFor,
    withKeySaved,
    withProfileDeleted,
    withProfileEnabled,
    withProfileSaved,
    type DraftProblem,
    type KeyKind,
    type Profile,
    type ProfileDraft,
    type SavedKey,
} from "@/sessions/profilesModel";
import { useAccountSettings } from "@/store/accountSettings";
import { Dialog } from "./Dialog";
import { IconBack, IconChevron } from "./icons";
import { agentName, KNOWN_AGENTS } from "./NewSessionScreen";
import { SwitchSetting } from "./SettingControls";

const KIND_LABEL = { apiKey: "profKindApiKey", token: "profKindToken", password: "profKindPassword", other: "profKindOther" } as const satisfies Record<KeyKind, MessageKey>;
const PROBLEM = { name: "profProblemName", envLine: "profProblemLine", envName: "profProblemVarName", keyName: "profProblemVarName" } as const satisfies Record<DraftProblem, MessageKey>;

/** Copy for the settings search. */
export const profilesSearchTexts = () => [t("profilesTitle"), t("profProfiles"), t("profSavedKeys"), "API key"];

type Editing = { t: "profile"; profile: Profile | null; draft: ProfileDraft } | { t: "key"; key: SavedKey | null } | null;

/** Profiles (the variables an agent starts with) and the saved keys they use. */
export function ProfilesSettingsScreen() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s = settings ?? {};
    const profiles = allProfiles(s);
    const keys = savedKeys(s);
    const [editing, setEditing] = useState<Editing>(null);

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("profilesTitle")}</h1>
                    <p className="dialog-hint">{t("profilesHint")}</p>
                    <section className="settings-section">
                        <h2>{t("profProfiles")}</h2>
                        {profiles.map((p) => (
                            <button key={p.id} type="button" className="setting setting-link" disabled={!loaded} onClick={() => setEditing({ t: "profile", profile: p, draft: draftOf(p) })} data-testid={`prof-${p.id}`}>
                                <div className="text">
                                    <div className="label">{p.name}</div>
                                    <div className="desc">{profileSummary(s, p)}</div>
                                </div>
                                <IconChevron />
                            </button>
                        ))}
                        <div>
                            <button type="button" className="btn" disabled={!loaded} onClick={() => setEditing({ t: "profile", profile: null, draft: draftOf(null) })} data-testid="prof-add">
                                {t("profAdd")}
                            </button>
                        </div>
                    </section>
                    <section className="settings-section">
                        <h2>{t("profSavedKeys")}</h2>
                        <p className="dialog-hint">{t("profKeysSectionHint")}</p>
                        {keys.length === 0 && <p className="dialog-hint">{t("profKeysNone")}</p>}
                        {keys.map((k) => (
                            <button key={k.id} type="button" className="setting setting-link" disabled={!loaded} onClick={() => setEditing({ t: "key", key: k })} data-testid={`key-${k.id}`}>
                                <div className="text">
                                    <div className="label">{k.name}</div>
                                    <div className="desc">{k.readable ? t(KIND_LABEL[k.kind]) : t("profKeyUnreadable")}</div>
                                </div>
                                <IconChevron />
                            </button>
                        ))}
                        <div>
                            <button type="button" className="btn" disabled={!loaded} onClick={() => setEditing({ t: "key", key: null })} data-testid="key-add">
                                {t("profKeyAdd")}
                            </button>
                        </div>
                    </section>
                    {error && (
                        <p className="error" role="alert">
                            {t("errGeneric")}
                        </p>
                    )}
                </div>
            </div>
            {editing?.t === "profile" && (
                <ProfileDialog
                    key={editing.profile?.id ?? `new:${editing.draft.name}`}
                    settings={s}
                    profile={editing.profile}
                    initial={editing.draft}
                    keys={keys}
                    onClose={() => setEditing(null)}
                    onCopy={(p) => setEditing({ t: "profile", profile: null, draft: draftOf(p) })}
                    onSave={(change) => {
                        void save(change);
                        setEditing(null);
                    }}
                />
            )}
            {editing?.t === "key" && (
                <KeyDialog
                    keyItem={editing.key}
                    onClose={() => setEditing(null)}
                    onSave={(change) => {
                        void save(change);
                        setEditing(null);
                    }}
                />
            )}
        </>
    );
}

function secretNames(p: Profile) {
    return p.requirements.filter((r) => r.kind === "secret").map((r) => r.name);
}

function profileSummary(s: AccountSettings, p: Profile): string {
    const names = secretNames(p);
    const linked = names.filter((n) => keyFor(s, p.id, n)).length;
    return [
        agentName(p.agent),
        t(profileEnabled(s, p) ? "optOn" : "optOff"),
        p.builtIn ? t("profBuiltIn") : null,
        names.length ? t("profKeysCount").replace("{n}", String(linked)).replace("{m}", String(names.length)) : null,
    ]
        .filter(Boolean)
        .join(" · ");
}

function ProfileDialog({
    settings,
    profile,
    initial,
    keys,
    onClose,
    onCopy,
    onSave,
}: {
    settings: AccountSettings;
    profile: Profile | null;
    initial: ProfileDraft;
    keys: SavedKey[];
    onClose: () => void;
    onCopy: (p: Profile) => void;
    onSave: (change: (s: AccountSettings) => AccountSettings) => void;
}) {
    const editable = !profile?.builtIn;
    const [draft, setDraft] = useState(initial);
    const [enabled, setEnabled] = useState(profile ? profileEnabled(settings, profile) : true);
    const parsed = parseDraft(draft);
    const keyNames = editable ? parsed.keys : profile ? secretNames(profile) : [];
    const [links, setLinks] = useState<Record<string, string>>(() =>
        Object.fromEntries((profile ? secretNames(profile) : []).map((n) => [n, keyFor(settings, profile!.id, n) ?? ""])),
    );
    const [tried, setTried] = useState(false);
    const set = (patch: Partial<ProfileDraft>) => setDraft((d) => ({ ...d, ...patch }));

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (editable && parsed.problem) return;
        const id = profile?.id ?? crypto.randomUUID();
        onSave((s) => {
            let next = editable ? withProfileSaved(s, id, draft, Date.now()) : s;
            const p = allProfiles(next).find((x) => x.id === id);
            if (p) next = withProfileEnabled(next, p, enabled);
            for (const n of keyNames) next = withKeyFor(next, id, n, links[n] || null);
            return next;
        });
    };

    return (
        <Dialog title={profile ? profile.name : t("profNew")} onClose={onClose} testId="prof-dialog">
            <form className="dialog-form" onSubmit={submit} noValidate>
                <SwitchSetting label={t("notifEnabled")} hint={t("profEnabledHint")} checked={enabled} onChange={setEnabled} testId="prof-enabled" />
                {editable || !profile ? (
                    <>
                        <label className="field-label" htmlFor="prof-name">
                            {t("profName")}
                        </label>
                        <input id="prof-name" className="input" maxLength={100} value={draft.name} autoFocus={!profile} onChange={(e) => set({ name: e.target.value })} data-testid="prof-name" />
                        <label className="field-label" htmlFor="prof-agent">
                            {t("agent")}
                        </label>
                        <select id="prof-agent" className="input" value={draft.agent} onChange={(e) => set({ agent: e.target.value })} data-testid="prof-agent">
                            {KNOWN_AGENTS.map((a) => (
                                <option key={a} value={a}>
                                    {agentName(a)}
                                </option>
                            ))}
                        </select>
                        <label className="field-label" htmlFor="prof-env">
                            {t("profEnv")}
                        </label>
                        <textarea
                            id="prof-env"
                            className="input textarea mono-input"
                            rows={6}
                            spellCheck={false}
                            autoCapitalize="off"
                            value={draft.env}
                            placeholder="ANTHROPIC_BASE_URL=https://…"
                            onChange={(e) => set({ env: e.target.value })}
                            data-testid="prof-env"
                        />
                        <p className="dialog-hint">{t("profEnvHint")}</p>
                        <label className="field-label" htmlFor="prof-keys">
                            {t("profKeys")}
                        </label>
                        <input id="prof-keys" className="input mono-input" spellCheck={false} autoCapitalize="off" value={draft.keys} placeholder="OPENAI_API_KEY" onChange={(e) => set({ keys: e.target.value })} data-testid="prof-keys" />
                        <p className="dialog-hint">{t("profKeysHint")}</p>
                    </>
                ) : (
                    <>
                        <p className="dialog-hint">{profile.machineLogin ? t("profMachineLogin") : `${agentName(profile.agent)} · ${t("profBuiltIn")}`}</p>
                        {profile.env.length > 0 && (
                            <>
                                <h3 className="field-label">{t("profEnv")}</h3>
                                <pre className="input mono-input prof-env">{profile.env.map((e) => `${e.name}=${e.value}`).join("\n")}</pre>
                            </>
                        )}
                    </>
                )}

                {keyNames.length > 0 && (
                    <>
                        <h3 className="field-label">{t("profLinks")}</h3>
                        {keyNames.map((n) => (
                            <label key={n} className="field">
                                <span className="mono">{n}</span>
                                <select className="input" value={links[n] ?? ""} onChange={(e) => setLinks((l) => ({ ...l, [n]: e.target.value }))} data-testid={`prof-link-${n}`}>
                                    <option value="">{t("profFromMachineOpt")}</option>
                                    {keys.map((k) => (
                                        <option key={k.id} value={k.id}>
                                            {k.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ))}
                        {keys.length === 0 && <p className="dialog-hint">{t("profNoKeysYet")}</p>}
                    </>
                )}

                {tried && editable && parsed.problem && (
                    <p className="error" role="alert" data-testid="prof-problem">
                        {t(PROBLEM[parsed.problem]).replace("{line}", parsed.line ?? "")}
                    </p>
                )}
                <div className="dialog-actions">
                    {profile && !profile.builtIn && (
                        <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => onSave((s) => withProfileDeleted(s, profile.id))}
                            data-testid="prof-delete"
                        >
                            {t("delete")}
                        </button>
                    )}
                    {profile && (
                        <button type="button" className="btn" onClick={() => onCopy(profile)} data-testid="prof-copy">
                            {t("profCopy")}
                        </button>
                    )}
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" data-testid="prof-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

function KeyDialog({ keyItem, onClose, onSave }: { keyItem: SavedKey | null; onClose: () => void; onSave: (change: (s: AccountSettings) => AccountSettings) => void }) {
    const [name, setName] = useState(keyItem?.name ?? "");
    const [kind, setKind] = useState<KeyKind>(keyItem?.kind ?? "apiKey");
    const [value, setValue] = useState("");
    const [tried, setTried] = useState(false);
    const needsValue = !keyItem || !keyItem.readable;
    const problem: MessageKey | null = !name.trim() ? "profProblemName" : needsValue && !value.trim() ? "profKeyValueMissing" : null;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (problem) return;
        const id = keyItem?.id ?? crypto.randomUUID();
        onSave((s) => withKeySaved(s, { id, name, kind }, value.trim() ? value : null, Date.now()));
    };

    return (
        <Dialog title={t(keyItem ? "profKeyEdit" : "profKeyNew")} onClose={onClose} testId="key-dialog">
            <form className="dialog-form" onSubmit={submit} noValidate>
                <label className="field-label" htmlFor="key-name">
                    {t("profName")}
                </label>
                <input id="key-name" className="input" maxLength={100} autoFocus value={name} placeholder="DeepSeek" onChange={(e) => setName(e.target.value)} data-testid="key-name" />
                <label className="field-label" htmlFor="key-kind">
                    {t("profKeyKind")}
                </label>
                <select id="key-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as KeyKind)} data-testid="key-kind">
                    {KEY_KINDS.map((k) => (
                        <option key={k} value={k}>
                            {t(KIND_LABEL[k])}
                        </option>
                    ))}
                </select>
                <label className="field-label" htmlFor="key-value">
                    {t("profKeyValue")}
                </label>
                <input
                    id="key-value"
                    className="input mono-input"
                    type="password"
                    autoComplete="new-password"
                    value={value}
                    placeholder={keyItem?.readable ? t("notifSecretKept") : ""}
                    onChange={(e) => setValue(e.target.value)}
                    data-testid="key-value"
                />
                <p className="dialog-hint">{keyItem && !keyItem.readable ? t("profKeyUnreadable") : t("profKeyValueHint")}</p>
                {tried && problem && (
                    <p className="error" role="alert" data-testid="key-problem">
                        {t(problem)}
                    </p>
                )}
                <div className="dialog-actions">
                    {keyItem && (
                        <button type="button" className="btn btn-danger" onClick={() => onSave((s) => withKeyDeleted(s, keyItem.id))} data-testid="key-delete">
                            {t("delete")}
                        </button>
                    )}
                    <span className="spacer" />
                    <button type="button" className="btn" onClick={onClose}>
                        {t("cancel")}
                    </button>
                    <button className="btn btn-primary" data-testid="key-save">
                        {t("save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
