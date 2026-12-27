import Constants from 'expo-constants';

function normalizeScheme(raw: unknown): string {
    return String(raw ?? '').trim().toLowerCase();
}

function listConfiguredAppUrlSchemes(): string[] {
    const scheme = Constants.expoConfig?.scheme;
    const entries = typeof scheme === 'string' ? [scheme] : Array.isArray(scheme) ? scheme : [];
    const seen = new Set<string>();
    const result: string[] = [];

    for (const entry of entries) {
        const value = normalizeScheme(entry);
        if (!value || seen.has(value)) continue;
        seen.add(value);
        result.push(value);
    }

    return result;
}

export function resolveAppUrlScheme(): string {
    const configured = listConfiguredAppUrlSchemes()[0];
    if (configured) return configured;
    return 'halohive';
}

export function resolveAppUrlProtocol(): string {
    return `${resolveAppUrlScheme()}:`;
}

export function listAcceptedHaloHiveUrlSchemes(): readonly string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const scheme of listConfiguredAppUrlSchemes()) {
        const value = normalizeScheme(scheme);
        if (!value || seen.has(value)) continue;
        seen.add(value);
        result.push(value);
    }

    if (!seen.has('halohive')) {
        seen.add('halohive');
        result.push('halohive');
    }

    return result;
}

export function isAcceptedHaloHiveUrlProtocol(protocol: string): boolean {
    const normalized = normalizeScheme(String(protocol ?? '').replace(/:$/, ''));
    if (!normalized) return false;
    if (listAcceptedHaloHiveUrlSchemes().includes(normalized)) return true;
    return normalized.startsWith('halohive');
}
