import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";

import { t } from "@/i18n";
import type { ModelChoice } from "@/sessions/controlsModel";
import { customModelOf, filterModels, readCustomModel, showModelSearch } from "@/sessions/modelPickerModel";
import { AgentMark, agentMarkId } from "./AgentMark";
import { ComposerPopover } from "./ComposerPopover";
import { IconCaret, IconCheck, IconPencil, IconSearch } from "./icons";

/** Model chip under the composer; opens a card grid of the agent's models plus a custom model field. */
export function ModelPicker({ models, modelId, agent, disabled, onPick }: { models: ModelChoice[]; modelId: string | null; agent?: string | null; disabled?: boolean; onPick: (id: string) => void }) {
    const [open, setOpen] = useState(false);
    const wrap = useRef<HTMLDivElement>(null);
    const close = useCallback(() => setOpen(false), []);

    const current = models.find((m) => m.id === modelId);
    const mark = agentMarkId(agent);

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
                <span className="chip-text">{current?.name ?? modelId ?? t("model")}</span>
                <IconCaret />
            </button>
            {open && (
                <ComposerPopover anchor={wrap} onClose={close}>
                    <ModelPickerPanel
                        models={models}
                        modelId={modelId}
                        onPick={(id) => {
                            setOpen(false);
                            if (id !== modelId) onPick(id);
                        }}
                    />
                </ComposerPopover>
            )}
        </div>
    );
}

export function ModelPickerPanel({ models, modelId, onPick }: { models: ModelChoice[]; modelId: string | null; onPick: (id: string) => void }) {
    const [query, setQuery] = useState("");
    const custom = customModelOf(models, modelId);
    const [editing, setEditing] = useState(custom !== null);
    const [draft, setDraft] = useState(custom ?? "");
    const search = showModelSearch(models);
    const shown = useMemo(() => (search ? filterModels(models, query) : models), [models, query, search]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const id = readCustomModel(draft);
        if (id) onPick(id);
    };

    return (
        <div className="model-picker" role="dialog" aria-label={t("model")} data-testid="model-picker">
            <div className="model-picker-title">{t("model")}</div>
            {search && (
                <label className="model-picker-search">
                    <IconSearch size={15} />
                    <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchModels")} aria-label={t("searchModels")} data-testid="model-search" />
                </label>
            )}
            <div className="model-grid">
                {shown.map((m) => {
                    const on = !editing && m.id === modelId;
                    return (
                        <button type="button" key={m.id} className="model-card" aria-pressed={on} onClick={() => onPick(m.id)} data-testid={`model-option-${m.id}`}>
                            <span className="model-card-head">
                                <span className="model-card-name">{m.name}</span>
                                {on && <IconCheck size={15} className="model-card-check" />}
                            </span>
                            {m.description && <span className="model-card-desc">{m.description}</span>}
                        </button>
                    );
                })}
                {shown.length === 0 && <div className="model-picker-empty">{t("noModelsMatch")}</div>}
            </div>
            <button type="button" className="model-card model-card-custom" aria-pressed={editing} onClick={() => setEditing(true)} data-testid="model-custom">
                <IconPencil size={15} className="model-card-icon" />
                <span className="model-card-text">
                    <span className="model-card-name">{t("customModel")}</span>
                    <span className="model-card-desc">{t("customModelHint")}</span>
                </span>
                {editing && custom !== null && <IconCheck size={15} className="model-card-check" />}
            </button>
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
