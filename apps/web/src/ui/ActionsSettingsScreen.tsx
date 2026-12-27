import { useState } from "react";
import { Link } from "react-router";

import { t, type MessageKey } from "@/i18n";
import { ACTION_CATALOG, type ActionCatalogEntry, type ActionSurface } from "@/sessions/actionCatalog";
import {
    actionAllowed,
    actionBlocked,
    actionOn,
    groupedActions,
    withActionAllowed,
    withActionOn,
    withActionsReset,
    type ActionGroup,
} from "@/sessions/actionsSettingsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { Dialog } from "./Dialog";
import { IconBack, IconChevron } from "./icons";
import { SearchField } from "./SearchField";
import { SwitchSetting } from "./SettingControls";

const SURFACE_LABEL = { session_agent: "actSurfaceAgent", mcp: "actSurfaceMcp", cli: "actSurfaceCli" } as const satisfies Record<ActionSurface, MessageKey>;
const GROUP_LABEL = {
    sessions: "actGroupSessions",
    runs: "actGroupRuns",
    machines: "actGroupMachines",
    memory: "actGroupMemory",
    prompts: "actGroupPrompts",
    other: "actGroupOther",
} as const satisfies Record<ActionGroup, MessageKey>;

/** Every action agents can call, and where each one is allowed. */
export function ActionsSettingsScreen() {
    const { settings, error, save } = useAccountSettings();
    const loaded = settings !== null;
    const s = settings ?? {};
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState<ActionCatalogEntry | null>(null);
    const groups = groupedActions(query);

    const summary = (a: ActionCatalogEntry) => {
        const blocked = actionBlocked(s, a);
        if (blocked === "all") return t("optOff");
        return blocked.length ? `${t("actBlockedFor")} ${blocked.map((w) => t(SURFACE_LABEL[w])).join(", ")}` : null;
    };

    return (
        <>
            <header className="session-head">
                <Link to="/settings" className="icon-btn" aria-label={t("back")}>
                    <IconBack />
                </Link>
            </header>
            <div className="page">
                <div className="column settings">
                    <h1>{t("actionsTitle")}</h1>
                    <p className="dialog-hint">{t("actionsHint")}</p>
                    <SearchField value={query} onChange={setQuery} placeholder={t("actSearch")} testId="act-search" className="settings-search" bottom />
                    {groups.length === 0 && <p className="dialog-hint">{t("actNoMatch")}</p>}
                    {groups.map(([g, list]) => (
                        <section className="settings-section" key={g}>
                            <h2>{t(GROUP_LABEL[g])}</h2>
                            {list.map((a) => {
                                const note = summary(a);
                                return (
                                    <button key={a.id} type="button" className="setting setting-link" onClick={() => setOpen(a)} disabled={!loaded} data-testid={`act-${a.id}`}>
                                        <div className="text">
                                            <div className="label">{a.title}</div>
                                            <div className="desc">{note ?? a.desc}</div>
                                        </div>
                                        <IconChevron />
                                    </button>
                                );
                            })}
                        </section>
                    ))}
                    <section className="settings-section">
                        <div className="setting">
                            <div className="text">
                                <div className="label">{t("actRestore")}</div>
                                <div className="desc">{t("actRestoreHint")}</div>
                            </div>
                            <button type="button" className="btn" disabled={!loaded} onClick={() => void save(withActionsReset)} data-testid="act-reset">
                                {t("actRestore")}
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
            {open && (
                <Dialog title={open.title} onClose={() => setOpen(null)} testId="act-dialog">
                    <div className="dialog-form">
                        {open.desc && <p className="dialog-hint">{open.desc}</p>}
                        {open.danger && <p className="dialog-hint">{t("actDanger")}</p>}
                        <p className="dialog-hint mono">{open.id}</p>
                        <SwitchSetting label={t("actAllowed")} hint={t("actAllowedHint")} checked={actionOn(s, open.id)} onChange={(v) => void save((x) => withActionOn(x, open.id, v))} testId="act-on" />
                        {open.where.map((w) => (
                            <SwitchSetting
                                key={w}
                                label={t(SURFACE_LABEL[w])}
                                checked={actionAllowed(s, open.id, w)}
                                disabled={!actionOn(s, open.id)}
                                onChange={(v) => void save((x) => withActionAllowed(x, open.id, w, v))}
                                testId={`act-surface-${w}`}
                            />
                        ))}
                        <div className="dialog-actions">
                            <span className="spacer" />
                            <button type="button" className="btn" onClick={() => setOpen(null)} data-testid="act-done">
                                {t("close")}
                            </button>
                        </div>
                    </div>
                </Dialog>
            )}
        </>
    );
}

/** For the Settings search: the page's own words plus every action title. */
export const actionsSearchTexts = () => [t("actionsTitle"), t("actionsHint"), ...ACTION_CATALOG.map((a) => a.title)];
