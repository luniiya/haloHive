// Office packs from files: import one, remove one, or save the current office as a pack to build on.

import { useRef, useState } from "react";

import { t } from "@/i18n";
import { Dialog } from "@/ui/Dialog";
import { IconExport, IconImport, IconTrash } from "@/ui/icons";
import { downloadJson } from "./layoutFileModel";
import type { Layout } from "./officeModel";
import { getOfficePack, importOfficePack, officeFor, packName, removeOfficePack, useOfficePacks } from "./packs";
import { packTemplate } from "./packs/packFileModel";
import { isImported } from "./packs/packStore";

type Status = { kind: "added"; name: string } | { kind: "bad"; errors: string[] } | { kind: "full" };

/** `onStyle` switches the office: to a pack that was just imported, or away from one that was removed. */
export function OfficePacksDialog({ layout, styleId, onStyle, onClose }: { layout: Layout; styleId: string; onStyle: (id: string) => void; onClose: () => void }) {
    const packs = useOfficePacks().filter(isImported);
    const file = useRef<HTMLInputElement>(null);
    const [status, setStatus] = useState<Status | null>(null);
    const load = async (f: File) => {
        const got = await importOfficePack(await f.text());
        if (got.ok) {
            setStatus({ kind: "added", name: got.pack.name });
            onStyle(got.pack.id);
        } else setStatus(got.reason === "storage" ? { kind: "full" } : { kind: "bad", errors: got.errors });
    };
    const remove = (id: string) => {
        setStatus(null);
        if (removeOfficePack(id) && id === styleId) onStyle(officeFor(null).id);
    };
    const save = () => {
        const pack = getOfficePack(styleId) ?? officeFor(null).pack;
        downloadJson(`office-pack-${pack.id}.json`, packTemplate(pack, layout, isImported(pack)));
    };
    return (
        <Dialog title={t("officePacks")} onClose={onClose} testId="office-packs" closeButton>
            <p className="dialog-hint">{t("officePacksHint")}</p>
            {packs.length === 0 && <p className="dialog-text">{t("officePackNone")}</p>}
            {packs.length > 0 && (
                <ul className="office-packs">
                    {packs.map((p) => (
                        <li key={p.id} data-testid={`office-pack-${p.id}`}>
                            <i style={{ background: p.previewColor ?? officeFor(p.id).tokens.light.backdrop }} />
                            <div>
                                <b>{packName(p)}</b>
                                <small>{[p.version, p.author, p.description].filter(Boolean).join(" · ")}</small>
                            </div>
                            <button type="button" className="icon-btn" aria-label={`${t("officeRemove")}: ${packName(p)}`} title={t("officeRemove")} onClick={() => remove(p.id)} data-testid={`office-pack-remove-${p.id}`}>
                                <IconTrash size={16} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div role="status">
                {status?.kind === "added" && <p className="dialog-text">{t("officePackAdded").replace("{name}", () => status.name)}</p>}
                {status?.kind === "full" && <p className="dialog-error">{t("officePackFull")}</p>}
                {status?.kind === "bad" && (
                    <div className="dialog-error" data-testid="office-pack-errors">
                        {t("officePackBad")}
                        <ul className="office-pack-errors">
                            {status.errors.slice(0, 20).map((e) => (
                                <li key={e}>{e}</li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
            <input
                ref={file}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void load(f);
                }}
                data-testid="office-pack-file"
            />
            <div className="dialog-actions dialog-actions-stack">
                <button type="button" className="btn" onClick={save} data-testid="office-pack-export">
                    <IconExport size={16} /> {t("officePackExport")}
                </button>
                <button type="button" className="btn btn-primary" onClick={() => file.current?.click()} data-testid="office-pack-import">
                    <IconImport size={16} /> {t("officePackImport")}
                </button>
            </div>
        </Dialog>
    );
}
