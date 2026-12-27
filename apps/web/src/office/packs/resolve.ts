// Fills a pack's gaps from its base, all the way down to the default office.

import type { Scheme, StyleKit, StyleTokens } from "../styles/types";
import { dressKit } from "./dressKit";
import { bubbleTokens, lightingOf, paletteFor } from "./paletteModel";
import type { OfficePackRegistry } from "./registry";
import { backdropPainter, GROUNDS } from "./scenes";
import type { BackdropPainter, CatalogEntry, OfficePack, ResolvedOffice } from "./types";

const both = <T>(make: (scheme: Scheme) => T): Record<Scheme, T> => ({ light: make("light"), dark: make("dark") });

function ownBackdrop(pack: OfficePack): BackdropPainter | null {
    if (typeof pack.backdrop === "function") return pack.backdrop;
    if (pack.backdrop) return backdropPainter(pack.backdrop);
    const day = paletteFor(pack, "light").backdrop;
    const night = paletteFor(pack, "dark").backdrop;
    if (!day && !night) return null;
    return backdropPainter({ colors: [day ?? night!], nightColors: [night!] });
}

function build(registry: OfficePackRegistry, pack: OfficePack, seen: readonly OfficePack[]): ResolvedOffice {
    const root = registry.fallback;
    let parent: ResolvedOffice | null = null;
    if (pack !== root) {
        const base = registry.get(pack.base) ?? root;
        // packs based on each other: stop at the default office
        parent = build(registry, base === pack || seen.includes(base) ? root : base, [...seen, pack]);
    }
    const palettes = both((s) => paletteFor(pack, s));
    const dayNight = pack.supportsDayNight ?? parent?.dayNight ?? true;
    const scene = pack.scene ?? parent?.outside.scene ?? root.scene;
    const ground = typeof pack.ground === "string" ? GROUNDS[pack.ground] : (pack.ground ?? (pack.scene ? pack.scene.ground : parent ? parent.outside.ground : root.scene.ground));
    const own = (pack.catalogExtensions ?? []).map((e): CatalogEntry => ({ skin: `${pack.id}/${e.id}`, name: e.name, like: e.like, sprite: e.sprite }));
    const catalog = [...(parent?.catalog ?? []), ...own];
    const kits = new Map<Scheme, Promise<StyleKit>>();
    return {
        id: pack.id,
        pack,
        dayNight,
        tokens: both((s): StyleTokens => ({ ...root.tokens[s], ...parent?.tokens[s], ...bubbleTokens(palettes[s]), ...pack.tokens?.[s] })),
        lighting: both((s) => lightingOf(palettes[s]) ?? parent?.lighting[s] ?? null),
        // a pack with its own sky does not want its base's backdrop
        outside: { scene, ground, backdrop: ownBackdrop(pack) ?? (pack.scene ? null : (parent?.outside.backdrop ?? null)) },
        catalog,
        defaultLayout: pack.defaultLayout ?? parent?.defaultLayout ?? null,
        load(wanted) {
            const scheme = dayNight ? wanted : "light";
            let kit = kits.get(scheme);
            if (!kit) {
                const art = pack.kit ? pack.kit(scheme) : parent ? parent.load(scheme) : root.kit(scheme);
                // a base's extras are already in its art, unless this pack brings its own
                kit = art.then((base) => dressKit(base, { scheme, palette: pack.kit ? {} : palettes[scheme], sprites: pack.sprites ?? {}, catalog: pack.kit ? catalog : own }));
                kit.catch(() => kits.delete(scheme));
                kits.set(scheme, kit);
            }
            return kit;
        },
    };
}

const resolved = new WeakMap<readonly OfficePack[], Map<string, ResolvedOffice>>();

/** The office for a saved id: an unknown id (a pack that is not on this device) gives the default office. The same
 *  object until the registry changes, so its art and effects are not redone. */
export function resolveOffice(registry: OfficePackRegistry, id: string | null | undefined): ResolvedOffice {
    const pack = registry.get(id) ?? registry.fallback;
    const list = registry.list();
    let known = resolved.get(list);
    if (!known) resolved.set(list, (known = new Map()));
    let office = known.get(pack.id);
    if (!office) known.set(pack.id, (office = build(registry, pack, [])));
    return office;
}
