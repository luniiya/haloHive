import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { t } from "@/i18n";
import { rpcProblem } from "@/sessions/rpcProblemModel";
import type { ToolImage } from "@/transcript/mediaModel";
import { IconChevron, IconClose, IconImport, IconRetry } from "./icons";
import { clampZoom, NO_ZOOM, pixelated, releaseAction, toggleZoom, zoomAround, type Zoom } from "./imageViewerModel";
import { useMedia } from "./mediaLoader";
import { wheelSorter } from "./wheelModel";

/** Opens the viewer on `image`; `group` is what to page through when the session list lacks it. */
export type OpenImage = (image: ToolImage, group: readonly ToolImage[]) => void;
export const ImageGallery = createContext<OpenImage | null>(null);

/** Holds the session's pictures so any thumbnail opens the viewer on all of them. */
export function ImageGalleryProvider({ images, children }: { images: readonly ToolImage[]; children: ReactNode }) {
    const [open, setOpen] = useState<{ path: string; group: readonly ToolImage[] } | null>(null);
    const openImage = useCallback<OpenImage>((image, group) => setOpen({ path: image.path, group }), []);
    const list = open && images.some((i) => i.path === open.path) ? images : (open?.group ?? []);
    const index = open ? list.findIndex((i) => i.path === open.path) : -1;
    return (
        <ImageGallery.Provider value={openImage}>
            {children}
            {open && index >= 0 && (
                <ImageViewer images={list} index={index} onIndex={(i) => setOpen({ ...open, path: list[i]?.path ?? open.path })} onClose={() => setOpen(null)} />
            )}
        </ImageGallery.Provider>
    );
}

const GAP = 16;
const TAP_MS = 260;
const DOUBLE_TAP_MS = 300;

type Point = { x: number; y: number };
type Gesture =
    | { kind: "one"; start: Point; t0: number; zoom0: Zoom; axis: "x" | "y" | null; moved: boolean; mouse: boolean; onImage: boolean }
    | { kind: "pinch"; dist0: number; mid0: Point; zoom0: Zoom };

/** Full-screen picture viewer: pages with arrows, keys or swipes, zooms with pinch, wheel or double tap. */
export function ImageViewer({ images, index, onIndex, onClose }: { images: readonly ToolImage[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const current = useRef<HTMLImageElement | null>(null);
    const [zoom, setZoomState] = useState<Zoom>(NO_ZOOM);
    const zoomRef = useRef(zoom);
    const setZoom = (z: Zoom) => {
        zoomRef.current = z;
        setZoomState(z);
    };
    const [drag, setDrag] = useState<Point>({ x: 0, y: 0 });
    const [settling, setSettling] = useState(false);
    const [chrome, setChrome] = useState(true);
    const pointers = useRef(new Map<number, Point>());
    const gesture = useRef<Gesture | null>(null);
    const samples = useRef<{ t: number; x: number; y: number }[]>([]);
    const lastTap = useRef<{ t: number; at: Point } | null>(null);
    const tapTimer = useRef<number | undefined>(undefined);
    const busy = useRef(false);
    const pushed = useRef(false);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    const image = images[index];
    const hasPrev = index > 0;
    const hasNext = index < images.length - 1;

    const view = () => {
        const r = stage.current?.getBoundingClientRect();
        return { w: r?.width ?? window.innerWidth, h: r?.height ?? window.innerHeight, left: r?.left ?? 0, top: r?.top ?? 0 };
    };
    const fit = () => ({ w: current.current?.offsetWidth ?? 0, h: current.current?.offsetHeight ?? 0 });
    /** A screen point relative to the stage's center, the zoom's origin. */
    const fromCenter = (p: Point) => {
        const v = view();
        return { x: p.x - v.left - v.w / 2, y: p.y - v.top - v.h / 2 };
    };

    // a modal in the top layer; the phone's back button closes it instead of leaving the session
    useEffect(() => {
        const el = dialog.current;
        if (el && !el.open) el.showModal?.();
        history.pushState({ ...(history.state as object | null), imageViewer: true }, "");
        pushed.current = true;
        const onPop = () => {
            if (!pushed.current) return;
            pushed.current = false;
            closeRef.current();
        };
        window.addEventListener("popstate", onPop);
        return () => {
            window.removeEventListener("popstate", onPop);
            window.clearTimeout(tapTimer.current);
            el?.close?.();
        };
    }, []);

    const close = useCallback(() => {
        if (pushed.current) {
            pushed.current = false;
            history.back();
        }
        closeRef.current();
    }, []);

    // a new picture starts unzoomed
    useEffect(() => {
        setZoom(NO_ZOOM);
    }, [image?.path]);

    /** Slides the strip a full page, then swaps the index under it without animating. */
    const go = useCallback(
        (dir: -1 | 1) => {
            if (busy.current) return;
            if ((dir < 0 && !hasPrev) || (dir > 0 && !hasNext)) {
                setSettling(true);
                setDrag({ x: 0, y: 0 });
                return;
            }
            busy.current = true;
            setSettling(true);
            setDrag({ x: -dir * (view().w + GAP), y: 0 });
            window.setTimeout(() => {
                setSettling(false);
                setDrag({ x: 0, y: 0 });
                onIndex(index + dir);
                busy.current = false;
            }, 220);
        },
        [hasPrev, hasNext, index, onIndex],
    );

    const dismiss = () => {
        busy.current = true;
        setSettling(true);
        setDrag({ x: 0, y: view().h });
        window.setTimeout(close, 180);
    };

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "ArrowLeft") go(-1);
            else if (e.key === "ArrowRight") go(1);
            else return;
            e.preventDefault();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [go]);

    // wheel / trackpad pinch zooms around the cursor (needs a non-passive listener to stop page zoom); two fingers
    // sliding on a trackpad move a zoomed picture
    useEffect(() => {
        const el = stage.current;
        if (!el) return;
        const sortWheel = wheelSorter();
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const z = zoomRef.current;
            if (sortWheel(e) === "pan") {
                if (z.scale === 1) return;
                const lines = e.deltaMode === 1 ? 33 : 1;
                setSettling(false);
                setZoom(clampZoom({ ...z, x: z.x - e.deltaX * lines, y: z.y - e.deltaY * lines }, fit(), view()));
                return;
            }
            const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
            const next = zoomAround(z, z.scale * factor, fromCenter({ x: e.clientX, y: e.clientY }));
            setSettling(false);
            setZoom(next.scale < 1.02 ? NO_ZOOM : clampZoom(next, fit(), view()));
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, []);

    const startOne = (p: Point, mouse: boolean, onImage: boolean) => {
        gesture.current = { kind: "one", start: p, t0: performance.now(), zoom0: zoomRef.current, axis: null, moved: false, mouse, onImage };
        samples.current = [{ t: performance.now(), ...p }];
    };

    const onPointerDown = (e: React.PointerEvent) => {
        if (busy.current || (e.target as HTMLElement).closest("button, a")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        setSettling(false);
        const pts = [...pointers.current.values()];
        if (pts.length === 2) {
            const [a, b] = pts as [Point, Point];
            gesture.current = { kind: "pinch", dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid0: fromCenter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), zoom0: zoomRef.current };
            setDrag({ x: 0, y: 0 });
        } else if (pts.length === 1) {
            startOne({ x: e.clientX, y: e.clientY }, e.pointerType === "mouse", (e.target as HTMLElement).tagName === "IMG");
        }
    };

    const onPointerMove = (e: React.PointerEvent) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = gesture.current;
        if (!g) return;
        if (g.kind === "pinch") {
            const [a, b] = [...pointers.current.values()];
            if (!a || !b) return;
            const mid = fromCenter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            const z = zoomAround(g.zoom0, (g.zoom0.scale * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist0, g.mid0);
            setZoom({ scale: z.scale, x: z.x + mid.x - g.mid0.x, y: z.y + mid.y - g.mid0.y });
            return;
        }
        const dx = e.clientX - g.start.x;
        const dy = e.clientY - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) < 8) return;
        g.moved = true;
        samples.current.push({ t: performance.now(), x: e.clientX, y: e.clientY });
        if (samples.current.length > 6) samples.current.shift();
        if (g.zoom0.scale > 1) {
            setZoom(clampZoom({ ...g.zoom0, x: g.zoom0.x + dx, y: g.zoom0.y + dy }, fit(), view()));
            return;
        }
        g.axis ??= Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
        if (g.axis === "x") {
            // resist at the ends of the list
            const edge = (dx > 0 && !hasPrev) || (dx < 0 && !hasNext);
            setDrag({ x: edge ? dx / 3 : dx, y: 0 });
        } else {
            setDrag({ x: 0, y: dy > 0 ? dy : dy / 4 });
        }
    };

    const onTap = (g: Extract<Gesture, { kind: "one" }>) => {
        const now = performance.now();
        const prev = lastTap.current;
        if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(prev.at.x - g.start.x, prev.at.y - g.start.y) < 40) {
            window.clearTimeout(tapTimer.current);
            lastTap.current = null;
            setSettling(true);
            setZoom(clampZoom(toggleZoom(zoomRef.current, fromCenter(g.start)), fit(), view()));
            return;
        }
        lastTap.current = { t: now, at: g.start };
        window.clearTimeout(tapTimer.current);
        // a mouse click beside the picture closes; a touch tap shows or hides the bars
        const single = g.mouse ? (g.onImage || zoomRef.current.scale > 1 ? null : close) : () => setChrome((c) => !c);
        if (single) tapTimer.current = window.setTimeout(single, DOUBLE_TAP_MS);
    };

    const onPointerUp = (e: React.PointerEvent) => {
        if (!pointers.current.delete(e.pointerId)) return;
        const g = gesture.current;
        const left = [...pointers.current.values()];
        if (g?.kind === "pinch") {
            const z = zoomRef.current;
            setSettling(true);
            setZoom(z.scale < 1.05 ? NO_ZOOM : clampZoom(z, fit(), view()));
            // the finger still down carries on panning from here
            if (left[0] && left.length === 1) {
                startOne(left[0], false, true);
                if (gesture.current?.kind === "one") gesture.current.moved = true;
            } else gesture.current = null;
            return;
        }
        gesture.current = null;
        if (!g || left.length) return;
        if (!g.moved) {
            if (e.type === "pointerup" && performance.now() - g.t0 < TAP_MS * 2) onTap(g);
            return;
        }
        if (g.zoom0.scale > 1) return;
        const s = samples.current;
        const first = s[0] ?? { t: g.t0, ...g.start };
        const last = s[s.length - 1] ?? first;
        const dt = Math.max(1, last.t - first.t);
        const v = view();
        const action = releaseAction({
            dx: e.clientX - g.start.x,
            dy: e.clientY - g.start.y,
            vx: (last.x - first.x) / dt,
            vy: (last.y - first.y) / dt,
            width: v.w,
            height: v.h,
            hasPrev,
            hasNext,
        });
        if (action === "next") go(1);
        else if (action === "prev") go(-1);
        else if (action === "close" && g.axis === "y") dismiss();
        else {
            setSettling(true);
            setDrag({ x: 0, y: 0 });
        }
    };

    // the strip holds the neighbours too, so a swipe shows the next picture sliding in
    const slides = useMemo(() => [index - 1, index, index + 1].filter((i) => i >= 0 && i < images.length), [index, images.length]);
    const pull = drag.y > 0 ? Math.min(1, drag.y / (view().h * 0.6)) : 0;
    if (!image) return null;

    return (
        <dialog
            ref={dialog}
            className="viewer"
            aria-label={image.name}
            data-chrome={chrome ? "on" : "off"}
            style={{ "--veil": String(1 - pull * 0.85) } as React.CSSProperties}
            onCancel={(e) => {
                e.preventDefault();
                close();
            }}
        >
            <div
                ref={stage}
                className="viewer-stage"
                data-testid="image-viewer"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                <div
                    className="viewer-strip"
                    data-settling={settling || undefined}
                    style={{ transform: `translate3d(${drag.x}px, ${drag.y}px, 0) scale(${1 - pull * 0.25})` }}
                >
                    {slides.map((i) => images[i] && (
                        <div key={images[i].path} className="viewer-slide" style={{ left: `calc(${i - index} * (100% + ${GAP}px))` }}>
                            <Slide
                                image={images[i]!}
                                imgRef={i === index ? (el) => void (current.current = el) : undefined}
                                zoom={i === index ? zoom : NO_ZOOM}
                                settling={settling}
                            />
                        </div>
                    ))}
                </div>
            </div>
            <div className="viewer-bar">
                <button type="button" className="viewer-btn" aria-label={t("close")} title={t("close")} onClick={close} data-testid="viewer-close">
                    <IconClose />
                </button>
                <div className="viewer-title">
                    <bdi className="viewer-name">{image.name}</bdi>
                    {images.length > 1 && (
                        <span className="viewer-count">
                            {index + 1} / {images.length}
                        </span>
                    )}
                </div>
                <DownloadButton image={image} />
            </div>
            {hasPrev && (
                <button type="button" className="viewer-btn viewer-arrow" data-side="prev" aria-label={t("previousImage")} title={t("previousImage")} onClick={() => go(-1)}>
                    <IconChevron size={20} />
                </button>
            )}
            {hasNext && (
                <button type="button" className="viewer-btn viewer-arrow" data-side="next" aria-label={t("nextImage")} title={t("nextImage")} onClick={() => go(1)}>
                    <IconChevron size={20} />
                </button>
            )}
        </dialog>
    );
}

function Slide({ image, imgRef, zoom, settling }: { image: ToolImage; imgRef?: (el: HTMLImageElement | null) => void; zoom: Zoom; settling: boolean }) {
    const [attempt, setAttempt] = useState(0);
    const state = useMedia(image, attempt);
    const el = useRef<HTMLImageElement | null>(null);
    if (state && "failed" in state) {
        const problem = rpcProblem(state.failed);
        return (
            <button type="button" className="viewer-failed" onClick={() => setAttempt((n) => n + 1)}>
                <span>{t("imageUnavailable")}</span>
                {problem && <span>{t(problem)}</span>}
                <IconRetry size={16} />
            </button>
        );
    }
    if (!state) return <span className="viewer-loading" aria-label={t("loading")} />;
    return (
        <img
            ref={(node) => {
                el.current = node;
                imgRef?.(node);
            }}
            src={state.src}
            alt={image.name}
            draggable={false}
            data-settling={settling || undefined}
            data-zoomed={zoom.scale > 1 || undefined}
            data-pixelated={pixelated(zoom.scale, el.current?.clientWidth ?? 0, el.current?.naturalWidth ?? 0) || undefined}
            style={{ transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})` }}
        />
    );
}

function DownloadButton({ image }: { image: ToolImage }) {
    const state = useMedia(image, 0);
    const src = state && "src" in state ? state.src : null;
    if (!src) return <span className="viewer-btn-spacer" />;
    return (
        <a className="viewer-btn" href={src} download={image.name} aria-label={t("downloadImage")} title={t("downloadImage")}>
            <IconImport />
        </a>
    );
}
