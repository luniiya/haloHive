import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { createPortal } from "react-dom";
import { Dialog } from "./Dialog";
import { t } from "@/i18n";
import type { ModelChoice } from "@/sessions/controlsModel";
import { modelTags, pinRecent, recentModels, customModelOf, filterModels, readCustomModel, showModelSearch } from "@/sessions/modelPickerModel";
import { AgentMark, agentMarkId } from "./AgentMark";
import { ComposerPopover } from "./ComposerPopover";
import { IconCaret, IconCheck, IconPencil, IconSearch } from "./icons";

type PickerProps = {
    models: ModelChoice[];
    modelId: string | null;
    agent?: string | null;
    modal?: boolean;
    supportsFreeform?: boolean;
    onPick: (id: string) => void;
};

export function ModelPicker({ models, modelId, agent, disabled, onPick, modal, supportsFreeform }: PickerProps & { disabled?: boolean }) {
    const [open, setOpen] = useState(false);
    const wrap = useRef<HTMLDivElement>(null);
    const close = useCallback(() => setOpen(false), []);

    const current = models.find((m) => m.id === modelId);
    const mark = agentMarkId(agent);

    const panel = open && (
        <ModelPickerPanel
            models={models}
            modelId={modelId}
            agent={agent}
            modal={modal}
            supportsFreeform={supportsFreeform}
            onPick={(id) => {
                close();
                if (id !== modelId) onPick(id);
            }}
        />
    );

    return (
        <div className="model-picker-wrap" ref={wrap}>
            <button
                type="button"
                className="chip-select"
                data-testid="model-chip"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={t("model")}
                disabled={disabled}
                onClick={() => setOpen(!open)}
            >
                {mark && <AgentMark agent={mark} size={13} className="chip-icon" />}
                <span className="chip-text">{current?.name ?? modelId ?? (modal ? t("modeDefault") : t("model"))}</span>
                <IconCaret />
            </button>
            {open && (modal
                ? createPortal(<Dialog title={t("model")} className="model-dialog" closeButton onClose={close}>{panel}</Dialog>, document.body)
                : <ComposerPopover anchor={wrap} onClose={close}>{panel}</ComposerPopover>)}
        </div>
    );
}

export function ModelPickerPanel({ models, modelId, agent, modal, onPick, supportsFreeform = true }: PickerProps) {
    const [query, setQuery] = useState("");
    const custom = supportsFreeform ? customModelOf(models, modelId) : null;
    const [editing, setEditing] = useState(custom !== null);
    const [draft, setDraft] = useState(custom ?? "");
    const search = showModelSearch(models);
    const key = "halohive.recentModels." + (agent ?? "default");
    const [recent] = useState(() => {
        try {
            return recentModels(localStorage.getItem(key));
        } catch {
            return [];
        }
    });
    const ordered = useMemo(() => search ? pinRecent(models, recent) : models, [models, recent, search]);
    const shown = useMemo(() => query ? filterModels(ordered, query) : ordered, [ordered, query]);
    const [active, setActive] = useState(0);
    const listId = useId();
    const highlighted = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        const button = highlighted.current;
        if (button && active === 0) button.parentElement?.scrollTo?.(0, 0);
        else button?.scrollIntoView?.({ block: "nearest" });
    }, [active, query]);

    const pick = (id: string) => {
        try {
            if (search) localStorage.setItem(key, JSON.stringify(recentModels(localStorage.getItem(key), id)));
        } catch {
            // Storage can be disabled.
        }
        onPick(id);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const id = readCustomModel(draft);
        if (id) pick(id);
    };

    return (
        <div className="model-picker" role={modal ? undefined : "dialog"} aria-label={t("model")} data-testid="model-picker">
            {!modal && <div className="model-picker-title">{t("model")}</div>}
            {search && (
                <label className="model-picker-search">
                    <IconSearch size={15} />
                    <input
                        autoFocus
                        // Native showModal runs after React's autoFocus and checks the DOM attribute.
                        ref={(el) => { if (modal && el) el.autofocus = true; }}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-activedescendant={shown[active] ? listId + active : undefined}
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActive(0);
                        }}
                        onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (e.key === "Enter") {
                                if (shown[active]) pick(shown[active].id);
                            } else if (shown.length) {
                                setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
                            }
                        }}
                        placeholder={t("searchModels")} aria-label={t("searchModels")} data-testid="model-search" />
                </label>
            )}
            <div className="model-grid" id={listId} role={search ? "listbox" : undefined} aria-label={t("model")}>
                {shown.map((m, i) => {
                    const { provider, free } = modelTags(m.id);
                    const focused = search && active === i;
                    const on = !editing && m.id === modelId;
                    return (
                        <button type="button" key={m.id} className="model-card" id={listId + i}
                            role={search ? "option" : undefined} aria-selected={search ? on : undefined}
                            aria-pressed={search ? undefined : on} tabIndex={search ? -1 : undefined}
                            ref={focused ? highlighted : undefined} data-active={focused} onClick={() => pick(m.id)} data-testid={`model-option-${m.id}`}>
                            <span className="model-card-head">
                                <span className="model-card-name">{m.name}</span>
                                {free && <span className="model-free">{t("freeModel")}</span>}
                                {on && <IconCheck size={15} className="model-card-check" />}
                            </span>
                            {(provider || (search && recent.includes(m.id))) && (
                                <span className="model-tags">
                                    {provider && <span>{provider}</span>}
                                    {search && recent.includes(m.id) && <span>{t("recentModel")}</span>}
                                </span>
                            )}
                            {m.description && <span className="model-card-desc">{m.description}</span>}
                        </button>
                    );
                })}
                {shown.length === 0 && <div className="model-picker-empty">{t("noModelsMatch")}</div>}
            </div>
            {supportsFreeform && (
                <button type="button" className="model-card model-card-custom" aria-pressed={editing} onClick={() => setEditing(true)} data-testid="model-custom">
                    <IconPencil size={15} className="model-card-icon" />
                    <span className="model-card-text">
                        <span className="model-card-name">{t("customModel")}</span>
                        <span className="model-card-desc">{t("customModelHint")}</span>
                    </span>
                    {editing && custom !== null && <IconCheck size={15} className="model-card-check" />}
                </button>
            )}
            {editing && (
                <form className="model-custom-form" onSubmit={submit}>
                    <input
                        className="input"
                        autoFocus={!search}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="claude-opus-5-5"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        aria-label={t("customModel")}
                        data-testid="model-custom-input"
                    />
                    <button type="submit" className="btn btn-primary" disabled={!readCustomModel(draft)} data-testid="model-custom-save">
                        {t("save")}
                    </button>
                </form>
            )}
        </div>
    );
}
