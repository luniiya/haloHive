// Camera-pan parallax for the drifting sky clouds. Pure, so the depth math and wrap behavior can be tested.

/** The camera pan offset (in art pixels) the clouds follow. */
export type CloudPan = { x: number; y: number };
export type CloudOffset = { x: number; y: number };

/** Fractions of the camera pan each cloud layer follows: far clouds drift least, near wisps most. */
export const CLOUD_DEPTH = { far: 0.15, mid: 0.22, near: 0.32, wisp: 0.34 } as const;

/** How far a cloud layer shifts for a camera pan: a fraction (`depth`) of the pan on each axis. */
export function cloudParallaxOffset(cam: CloudPan, depth: number): CloudOffset {
    const d = Number.isFinite(depth) ? Math.max(0, Math.min(1, depth)) : 0;
    return { x: cam.x * d, y: cam.y * d };
}

/** Wraps a cloud coordinate into `[0, span)` for seamless tiling across positive and negative pan offsets. */
export function wrapCloud(value: number, span: number): number {
    if (!(span > 0) || !Number.isFinite(value)) return 0;
    return ((value % span) + span) % span;
}
