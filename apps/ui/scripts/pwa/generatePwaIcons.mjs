#!/usr/bin/env node
/**
 * Generates every PWA icon from ONE SVG source.
 *
 *   node apps/ui/scripts/pwa/generatePwaIcons.mjs [--source path/to/icon.svg]
 *
 * Source (default): apps/ui/sources/assets/pwa/icon.svg (a 512x512 square artwork; it may have
 * rounded corners / transparency).
 *
 * Outputs (apps/ui/public/icons/):
 *   icon.svg               - the source, served as the scalable favicon
 *   icon-192.png           - manifest "any" icon
 *   icon-512.png           - manifest "any" icon
 *   icon-maskable-512.png  - manifest "maskable" icon: opaque full-bleed background, artwork
 *                            scaled into the 80% safe zone so any platform mask keeps it whole
 *   icon-maskable-192.png  - same, smaller
 *   apple-touch-icon.png   - 180x180, opaque (iOS fills transparency with black and masks itself)
 *   favicon.png            - 64x64 PNG favicon (Expo also derives /favicon.ico from it)
 *
 * Rasterizes with `sharp` when it loads, else falls back to `rsvg-convert` + ImageMagick-free
 * compositing via an SVG wrapper, so it works even where sharp's native install failed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const uiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const PWA_BACKGROUND_COLOR = '#090a17';
export const PWA_THEME_COLOR = '#f5b942';
/** Fraction of a maskable icon the artwork may occupy (W3C safe zone is a centered 80% circle). */
export const MASKABLE_ART_SCALE = 0.8;

function parseArgs(argv) {
    const idx = argv.indexOf('--source');
    const source = idx !== -1 && argv[idx + 1] ? resolve(argv[idx + 1]) : resolve(uiRoot, 'sources/assets/pwa/icon.svg');
    const outIdx = argv.indexOf('--out');
    const outDir = outIdx !== -1 && argv[outIdx + 1] ? resolve(argv[outIdx + 1]) : resolve(uiRoot, 'public/icons');
    return { source, outDir };
}

/**
 * Wraps the source artwork in an opaque full-bleed square, scaled into the maskable safe zone.
 * Done in SVG so both rasterizers produce identical output.
 */
export function buildOpaqueSvg(sourceSvg, { scale, background }) {
    const size = 512;
    const inner = size * scale;
    const offset = (size - inner) / 2;
    const encoded = Buffer.from(sourceSvg, 'utf8').toString('base64');
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
        `<rect width="${size}" height="${size}" fill="${background}"/>`,
        `<image x="${offset}" y="${offset}" width="${inner}" height="${inner}" href="data:image/svg+xml;base64,${encoded}" xlink:href="data:image/svg+xml;base64,${encoded}"/>`,
        '</svg>',
    ].join('');
}

async function loadSharp() {
    try {
        const mod = await import('sharp');
        return mod.default ?? mod;
    } catch {
        return null;
    }
}

async function rasterize({ sharp, svg, size, outPath }) {
    if (sharp) {
        await sharp(Buffer.from(svg, 'utf8'), { density: Math.max(72, Math.ceil((72 * size) / 512) * 2) })
            .resize(size, size)
            .png({ compressionLevel: 9 })
            .toFile(outPath);
        return;
    }
    execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), '-o', outPath], { input: svg });
}

export async function generatePwaIcons({ source, outDir }) {
    const sourceSvg = readFileSync(source, 'utf8');
    mkdirSync(outDir, { recursive: true });
    const sharp = await loadSharp();

    const opaqueFullSvg = buildOpaqueSvg(sourceSvg, { scale: 1, background: PWA_BACKGROUND_COLOR });
    const maskableSvg = buildOpaqueSvg(sourceSvg, { scale: MASKABLE_ART_SCALE, background: PWA_BACKGROUND_COLOR });

    const outputs = [
        { file: 'icon-192.png', svg: sourceSvg, size: 192 },
        { file: 'icon-512.png', svg: sourceSvg, size: 512 },
        { file: 'icon-maskable-192.png', svg: maskableSvg, size: 192 },
        { file: 'icon-maskable-512.png', svg: maskableSvg, size: 512 },
        { file: 'apple-touch-icon.png', svg: opaqueFullSvg, size: 180 },
        { file: 'favicon.png', svg: sourceSvg, size: 64 },
    ];
    for (const output of outputs) {
        await rasterize({ sharp, svg: output.svg, size: output.size, outPath: resolve(outDir, output.file) });
    }
    copyFileSync(source, resolve(outDir, 'icon.svg'));
    return { rasterizer: sharp ? 'sharp' : 'rsvg-convert', files: [...outputs.map((o) => o.file), 'icon.svg'] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const result = await generatePwaIcons(parseArgs(process.argv));
    writeFileSync(1, `[pwa-icons] ${result.rasterizer}: ${result.files.join(', ')}\n`);
}
