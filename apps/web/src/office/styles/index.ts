import { pastelStyle } from "./pastel";
import { pixelAgentsStyle } from "./pixelAgents";
import type { OfficeStyle, Scheme, StyleKit } from "./types";

export const OFFICE_STYLES: readonly OfficeStyle[] = [pastelStyle, pixelAgentsStyle];

export const officeStyle = (id: string | null | undefined): OfficeStyle => OFFICE_STYLES.find((s) => s.id === id) ?? pastelStyle;

const kits = new Map<string, Promise<StyleKit>>();

/** The art for a style in a scheme, built once and reused. */
export function loadKit(style: OfficeStyle, scheme: Scheme): Promise<StyleKit> {
    const key = `${style.id}:${scheme}`;
    let kit = kits.get(key);
    if (!kit) {
        kit = style.load(scheme);
        kit.catch(() => kits.delete(key));
        kits.set(key, kit);
    }
    return kit;
}
