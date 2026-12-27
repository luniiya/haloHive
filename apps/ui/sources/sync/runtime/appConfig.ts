import Constants from 'expo-constants';

import { parseOptionalBooleanEnv } from '@halohive/protocol';
import { readConfiguredServerUrlEnv } from '@/sync/domains/server/readConfiguredServerUrlEnv';

export interface AppConfig {
    variant?: string;
    identityVariant?: string;
    cliNpmDistTag?: string;
    postHogKey?: string;
    postHogHost?: string;
    serverUrl?: string;
    socketForceWebsocketOnly?: boolean;
    filesPreviewMaxBytes?: number;
}

const DEFAULT_FILES_PREVIEW_MAX_BYTES = 2_500_000;

function parseBooleanEnv(value: string | undefined): boolean | undefined {
    const parsed = parseOptionalBooleanEnv(value);
    return parsed === null ? undefined : parsed;
}

function parseOptionalPositiveIntEnv(value: string | undefined): number | undefined {
    const raw = String(value ?? '').trim();
    if (!raw) return undefined;
    const num = Number(raw);
    if (!Number.isFinite(num)) return undefined;
    const int = Math.floor(num);
    if (int <= 0) return undefined;
    return int;
}

function readConfiguredFilesPreviewMaxBytesEnv(): number | undefined {
    return (
        parseOptionalPositiveIntEnv(process.env.EXPO_PUBLIC_HALOHIVE_FILES_PREVIEW_MAX_BYTES)
        ?? parseOptionalPositiveIntEnv(process.env.EXPO_PUBLIC_HAPPY_FILES_PREVIEW_MAX_BYTES)
        ?? parseOptionalPositiveIntEnv(process.env.EXPO_PUBLIC_FILES_PREVIEW_MAX_BYTES)
    );
}

/**
 * Loads app configuration from various manifest sources.
 * Looks for the "app" field in expoConfig.extra across different manifests
 * and merges them into a single configuration object.
 * 
 * Source: Constants.expoConfig, then EXPO_PUBLIC_* env overrides.
 */
export function loadAppConfig(): AppConfig {
    const config: Partial<AppConfig> = {};

    try {
        // Constants.expoConfig
        if (Constants.expoConfig?.extra?.app) {
            const appConfig = Constants.expoConfig.extra.app;
            if (typeof appConfig === 'object') {
                Object.assign(config, appConfig);
                if (__DEV__) console.log('[loadAppConfig] Loaded from Constants.expoConfig:', Object.keys(config));
            }
        }
    } catch (e) {
        console.warn('[loadAppConfig] Error accessing Constants.expoConfig:', e);
    }

    // EXPO_PUBLIC_* env vars override the baked config.
    const posthogKeyFromEnv = process.env.EXPO_PUBLIC_POSTHOG_KEY || process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
    if (posthogKeyFromEnv && config.postHogKey !== posthogKeyFromEnv) {
        if (__DEV__) console.log('[loadAppConfig] Override postHogKey from EXPO_PUBLIC_POSTHOG_KEY/EXPO_PUBLIC_POSTHOG_API_KEY');
        config.postHogKey = posthogKeyFromEnv;
    }
    if (process.env.EXPO_PUBLIC_POSTHOG_HOST && config.postHogHost !== process.env.EXPO_PUBLIC_POSTHOG_HOST) {
        if (__DEV__) console.log('[loadAppConfig] Override postHogHost from EXPO_PUBLIC_POSTHOG_HOST');
        config.postHogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST;
    }
    const configuredServerUrl = readConfiguredServerUrlEnv();
    if (configuredServerUrl && config.serverUrl !== configuredServerUrl) {
        if (__DEV__) console.log('[loadAppConfig] Override serverUrl from EXPO_PUBLIC_HALOHIVE_SERVER_URL/EXPO_PUBLIC_HAPPY_SERVER_URL/EXPO_PUBLIC_SERVER_URL');
        config.serverUrl = configuredServerUrl;
    }

    const forceWebsocketFromEnv = parseBooleanEnv(process.env.EXPO_PUBLIC_HALOHIVE_SOCKET_FORCE_WEBSOCKET);
    if (forceWebsocketFromEnv !== undefined && config.socketForceWebsocketOnly !== forceWebsocketFromEnv) {
        if (__DEV__) console.log('[loadAppConfig] Override socketForceWebsocketOnly from EXPO_PUBLIC_HALOHIVE_SOCKET_FORCE_WEBSOCKET');
        config.socketForceWebsocketOnly = forceWebsocketFromEnv;
    }

    const filesPreviewMaxBytesFromEnv = readConfiguredFilesPreviewMaxBytesEnv();
    if (filesPreviewMaxBytesFromEnv !== undefined && config.filesPreviewMaxBytes !== filesPreviewMaxBytesFromEnv) {
        if (__DEV__) console.log('[loadAppConfig] Override filesPreviewMaxBytes from EXPO_PUBLIC_*_FILES_PREVIEW_MAX_BYTES');
        config.filesPreviewMaxBytes = filesPreviewMaxBytesFromEnv;
    }

    const filesPreviewMaxBytesValue = typeof config.filesPreviewMaxBytes === 'number' && Number.isFinite(config.filesPreviewMaxBytes)
        ? Math.floor(config.filesPreviewMaxBytes)
        : null;
    config.filesPreviewMaxBytes = filesPreviewMaxBytesValue && filesPreviewMaxBytesValue > 0
        ? filesPreviewMaxBytesValue
        : DEFAULT_FILES_PREVIEW_MAX_BYTES;

    return config as AppConfig;
}
