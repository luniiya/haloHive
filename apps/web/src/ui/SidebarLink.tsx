import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Link, type LinkProps } from "react-router";

import type { SessionRow } from "@/api/sessions";
import { t } from "@/i18n";
import { parseMetadata, sessionTitle } from "@/sessions/sessionModel";
import { IconMore, IconPin } from "./icons";
import { SessionMenu } from "./SessionMenu";

export function SidebarLink({ row, pinned, rail, children, ...link }: LinkProps & { row: SessionRow; pinned: boolean; rail?: boolean }) {
    const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
    const close = useCallback(() => setPoint(null), []);
    const below = (el: HTMLElement) => {
        const rect = el.getBoundingClientRect();
        setPoint({ x: rect.left, y: rect.bottom });
    };
    const meta = point && parseMetadata(row.metadata);
    const anchor = (
        <Link {...link} onContextMenu={(e) => {
            e.preventDefault();
            if (e.clientX || e.clientY) setPoint({ x: e.clientX, y: e.clientY });
            else below(e.currentTarget);
        }}>
            {children}
            {pinned && <span className="row-pin" aria-label={t("pinned")} role="img"><IconPin size={rail ? 10 : 13} /></span>}
        </Link>
    );
    return <>
        {rail ? anchor : (
            <div className="sidebar-row">
                {anchor}
                <button className="icon-btn sidebar-more" aria-label={t("sessionActions")} aria-haspopup="menu"
                    aria-expanded={!!point} onClick={(e) => below(e.currentTarget)}>
                    <IconMore size={17} />
                </button>
            </div>
        )}
        {point && meta && createPortal(
            <SessionMenu row={row} meta={meta} title={sessionTitle(meta) || row.id.slice(0, 8)} context={{ ...point, close }} />,
            document.body,
        )}
    </>;
}
