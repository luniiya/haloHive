import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";

import type { SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { machineDetail } from "@/sessions/machinesModel";
import { filterProjectGroups, groupByProject, isProject, projectKey, projectName, projectsOf, shortPath, suggestedProjectsEnabled, suggestProjects, withProjectToggled } from "@/sessions/projectsModel";
import { useAccountSettings } from "@/store/accountSettings";
import { loadMachines, useStore } from "@/store/store";
import { IconBookmark, IconCaret, IconFolder, IconPlus } from "./icons";

const CLOSED_KEY = "halohive.closedProjects";

const newSessionHref = (machineId: string, path: string) => `/new?${new URLSearchParams({ machine: machineId, folder: path })}`;

/** Folded list of stopped sessions under a running list. Starts closed. */
export function StoppedFold({ rows, item, open: forceOpen = false, testId }: { rows: SessionRow[]; item: (r: SessionRow) => ReactNode; open?: boolean; testId?: string }) {
    const [open, setOpen] = useState(false);
    if (rows.length === 0) return null;
    const shown = open || forceOpen;
    return (
        <>
            <button className="stopped-toggle" aria-expanded={shown} onClick={() => setOpen(!open)} title={t("autoArchiveNote")} data-testid={testId}>
                <IconCaret className="caret" />
                {t("stoppedSessions").replace("{n}", String(rows.length))}
            </button>
            {shown && rows.map(item)}
        </>
    );
}

/** Sidebar Projects tab: bookmarked (machine, folder) pairs with their sessions, then suggestions. */
export function ProjectsList({ sessions, item, query = "", rowMatches = () => true }: { sessions: SessionRow[]; item: (r: SessionRow) => ReactNode; query?: string; rowMatches?: (r: SessionRow) => boolean }) {
    const { settings, save } = useAccountSettings();
    const machines = useStore((s) => s.machines);
    useEffect(() => {
        if (machines === null) void loadMachines().catch(() => undefined);
    }, [machines]);
    const [closed, setClosed] = useState<string[]>(() => {
        try {
            return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]") as string[];
        } catch {
            return [];
        }
    });

    const s0 = settings ?? {};
    const projects = useMemo(() => projectsOf(s0), [s0]);
    const machine = useMemo(() => {
        const byId = new Map((machines ?? []).map((m) => [m.id, machineDetail(m)]));
        return (id: string) => byId.get(id) ?? null;
    }, [machines]);
    const where = (machineId: string, path: string, home?: string | null) => {
        const m = machine(machineId);
        return [m?.name, shortPath(path, home ?? m?.homeDir)].filter(Boolean).join(" · ");
    };
    const searching = query.trim().length > 0;
    const allGroups = useMemo(() => groupByProject(projects, sessions), [projects, sessions]);
    const groups = filterProjectGroups(allGroups, query, (p) => where(p.machineId, p.path), rowMatches);
    const suggestions = useMemo(() => (suggestedProjectsEnabled(s0) && !searching ? suggestProjects(projects, sessions) : []), [s0, projects, sessions, searching]);

    if (settings === null) return null;

    const toggleOpen = (key: string) =>
        setClosed((c) => {
            const next = c.includes(key) ? c.filter((x) => x !== key) : [...c, key];
            localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
            return next;
        });
    const toggleProject = (machineId: string, path: string) => void save((s) => withProjectToggled(s, machineId, path));

    return (
        <>
            {searching && projects.length > 0 && groups.length === 0 && <div className="sidebar-empty">{t("noMatches")}</div>}
            {projects.length === 0 && (
                <div className="sidebar-empty" data-testid="projects-empty">
                    <strong>{t("projectsEmpty")}</strong>
                    {t("projectsEmptyHint")}
                </div>
            )}
            {groups.map(({ project, running, stopped }) => {
                const key = projectKey(project.machineId, project.path);
                const open = searching || !closed.includes(key);
                return (
                    <div className="list-group project" key={key} data-testid="project">
                        <div className="list-group-head folder-head">
                            <button className="project-toggle" aria-expanded={open} onClick={() => toggleOpen(key)} title={where(project.machineId, project.path)}>
                                <span className="project-tile" data-running={running.length > 0}>
                                    <IconFolder size={15} />
                                </span>
                                <span className="project-text">
                                    <span className="name">
                                        {projectName(project.path)}
                                        <IconCaret className="caret" size={12} />
                                    </span>
                                    <span className="where">{where(project.machineId, project.path)}</span>
                                </span>
                                {running.length > 0 && <span className="project-running">{running.length}</span>}
                            </button>
                            <Link to={newSessionHref(project.machineId, project.path)} className="icon-btn icon-btn-small" aria-label={t("startInProject")} title={t("startInProject")} data-testid="project-start">
                                <IconPlus size={15} />
                            </Link>
                            <button className="icon-btn icon-btn-small project-unpin" aria-label={t("removeProject")} title={t("removeProject")} onClick={() => toggleProject(project.machineId, project.path)}>
                                <IconBookmark size={15} filled />
                            </button>
                        </div>
                        {open && (
                            <>
                                {running.map(item)}
                                <StoppedFold rows={stopped} item={item} open={searching} />
                                {!searching && running.length === 0 && stopped.length === 0 && <div className="project-none">{t("noProjectSessions")}</div>}
                            </>
                        )}
                    </div>
                );
            })}
            {suggestions.length > 0 && (
                <div className="list-group" data-testid="projects-suggested">
                    <div className="list-group-head">{t("suggestedProjects")}</div>
                    {suggestions.map((sg) => (
                        <div className="suggested-project" key={projectKey(sg.machineId, sg.path)}>
                            <span className="project-tile project-tile-suggested">
                                <IconFolder size={15} />
                            </span>
                            <div className="suggested-text">
                                <span className="name">{projectName(sg.path)}</span>
                                <span className="where">{where(sg.machineId, sg.path, sg.homeDir)}</span>
                            </div>
                            <button className="icon-btn icon-btn-small" aria-label={t("addProject")} title={t("addProject")} onClick={() => toggleProject(sg.machineId, sg.path)} data-testid="project-add">
                                <IconBookmark size={15} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

/** Session `⋯` menu item: saves the session's machine and starting folder as a project, or removes it. */
export function ProjectMenuItem({ machineId, path, onDone }: { machineId: string; path: string; onDone: () => void }) {
    const { settings, save } = useAccountSettings();
    if (settings === null) return null;
    const on = isProject(settings, machineId, path);
    return (
        <button
            role="menuitem"
            className="menu-item menu-item-icon"
            data-testid="project-bookmark"
            onClick={() => {
                onDone();
                void save((s) => withProjectToggled(s, machineId, path));
            }}
        >
            <IconBookmark size={17} filled={on} />
            {t(on ? "removeProject" : "addProject")}
        </button>
    );
}
