/** Brand images that swap with the color scheme (dark artwork on light, light artwork on dark). */
export function Logotype({ className = "logotype" }: { className?: string }) {
    return (
        <>
            <img className={`${className} theme-light-only`} src="/brand/logotype-dark@2x.png" alt="haloHive" />
            <img className={`${className} theme-dark-only`} src="/brand/logotype-light@2x.png" alt="haloHive" />
        </>
    );
}

/** Pointy-top hexagon around (cx, cy). */
const hex = (cx: number, cy: number, r: number) =>
    Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 180) * (60 * k - 90);
        return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
    }).join(" ");

/** The six cells of the ring, sharing one frame; the middle stays open. */
const CELLS = [
    [25.16, 28.15],
    [38.84, 28.15],
    [45.68, 40],
    [38.84, 51.85],
    [25.16, 51.85],
    [18.32, 40],
] as const;

/** The small mark (the wordmark's "o"): a hollow ring of six recessed cells, no halo. Colors in styles.css (.logo-mark), per theme. */
export function LogoMark() {
    return (
        <svg className="logo-mark" viewBox="8.4 16.95 47.2 47.2" role="img" aria-label="haloHive">
            <defs>
                {CELLS.map(([x, y], i) => (
                    <clipPath key={i} id={`logo-cell-${i}`}>
                        <polygon points={hex(x, y, 6.5)} />
                    </clipPath>
                ))}
            </defs>
            <g strokeWidth="2" strokeLinejoin="round">
                {CELLS.map(([x, y], i) => (
                    <polygon key={i} points={hex(x, y, 8.9)} className="logo-frame" />
                ))}
                {CELLS.map(([x, y], i) => (
                    <polygon key={i} points={hex(x, y, 5.5)} className="logo-crescent" />
                ))}
                {CELLS.map(([x, y], i) => (
                    <g key={i} clipPath={`url(#logo-cell-${i})`}>
                        <polygon points={hex(x, y + 1.3, 5.3)} className="logo-cell" />
                    </g>
                ))}
            </g>
            {CELLS.map(([x, y], i) => (
                <path key={i} d={`M${(x - 3).toFixed(2)} ${(y + 0.4).toFixed(2)}l1.7 -2.9`} className="logo-shine" strokeWidth="1.5" strokeLinecap="round" fill="none" />
            ))}
        </svg>
    );
}
