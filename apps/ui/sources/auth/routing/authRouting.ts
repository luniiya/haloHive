export function isPublicRouteForUnauthenticated(segments: string[]): boolean {
    // expo-router includes route groups like "(app)" in segments.
    const normalized = segments.filter((s) => !(s.startsWith('(') && s.endsWith(')')));

    if (normalized.length === 0) return true;
    const first = normalized[0];

    // Home (first-run setup / sign in / sign up)
    if (first === 'index') return true;

    // CLI device-login approval: signed-out visitors sign in on the page and continue.
    if (first === 'device') return true;

    // Server configuration must be reachable before authentication.
    if (first === 'server') return true;
    if (first === 'settings' && normalized[1] === 'server') return true;

    // Public share links must work unauthenticated.
    if (first === 'share') return true;

    return false;
}
