// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getAppEnvironmentConfig } = require('./appVariantConfig.cjs');
const { EXPO_PROJECT_CONFIG } = require('./appProjectConfig.cjs');

function normalizeVariantOverride(raw) {
    const value = String(raw ?? '').trim().toLowerCase();
    if (!value) return '';
    if (value === 'preview' || value.includes('preview')) return 'preview';
    if (value === 'development' || value === 'dev' || value.endsWith('dev') || value.includes('development')) return 'development';
    if (
        value === 'production' ||
        value === 'prod' ||
        value === 'stable' ||
        value.includes('production') ||
        value.includes('stable')
    ) {
        return 'production';
    }
    return '';
}

function resolveOptionalAppLocalConfigModule() {
    const explicitPath = (process.env.EXPO_APP_LOCAL_CONFIG_PATH || '').trim();
    const candidates = explicitPath ? [explicitPath] : ['./app.local.js'];

    for (const candidatePath of candidates) {
        try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const mod = require(candidatePath);
            return mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod;
        } catch (error) {
            if (explicitPath) {
                throw error;
            }
        }
    }

    return null;
}

const appLocalConfigModule = resolveOptionalAppLocalConfigModule();
if (appLocalConfigModule && typeof appLocalConfigModule === 'object') {
    const envOverrides = appLocalConfigModule.env;
    if (envOverrides && typeof envOverrides === 'object') {
        for (const [key, value] of Object.entries(envOverrides)) {
            if (typeof key === 'string') {
                process.env[key] = value == null ? '' : String(value);
            }
        }
    }
}

const DEFAULTS = {
    slug: EXPO_PROJECT_CONFIG.slug,
};

// Allow opt-in overrides for local dev tooling without changing upstream defaults.
const nameOverride = (process.env.EXPO_APP_NAME || '').trim();
const slugOverride = (process.env.EXPO_APP_SLUG || '').trim();
const versionOverride = (process.env.EXPO_APP_VERSION || '').trim();
const appVariantOverride = normalizeVariantOverride(process.env.HALOHIVE_APP_VARIANT_OVERRIDE);
// eslint-disable-next-line @typescript-eslint/no-var-requires
const packageJson = (() => {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        return require('./package.json');
    } catch {
        return null;
    }
})();
const packageJsonVersion =
    packageJson && typeof packageJson.version === 'string'
        ? packageJson.version.trim()
        : '';

const rawAppEnvironment = process.env.APP_ENV || 'development';
const appEnvironmentConfig = getAppEnvironmentConfig(rawAppEnvironment);
const appVariant = appEnvironmentConfig.logicalVariant;
const appIdentityVariant = appEnvironmentConfig.id;

// If APP_ENV is unknown, fall back to development-safe defaults to avoid generating
// an invalid Expo config with undefined identifiers.
const name = nameOverride || appEnvironmentConfig.name;
const slug = slugOverride || DEFAULTS.slug;

const normalizeCiFlag = (raw) => {
    const value = String(raw ?? '').trim().toLowerCase();
    return value === '1' || value === 'true' || value === 'yes';
};

const isBuildContext = normalizeCiFlag(process.env.CI);

const releaseChannel = appEnvironmentConfig.updatesChannel;
const variantFeaturePolicyEnv = appEnvironmentConfig.featurePolicyEnv;
const buildFeaturePolicyEnv =
    releaseChannel === 'production' ? 'production' : releaseChannel === 'preview' ? 'preview' : '';
const resolvedFeaturePolicyEnv = variantFeaturePolicyEnv || (isBuildContext ? buildFeaturePolicyEnv : '');
if (!process.env.EXPO_PUBLIC_HALOHIVE_FEATURE_POLICY_ENV && resolvedFeaturePolicyEnv) {
    process.env.EXPO_PUBLIC_HALOHIVE_FEATURE_POLICY_ENV = resolvedFeaturePolicyEnv;
}

// The URL scheme is used by expo-router/expo-linking to build links.
const schemeOverride = (process.env.EXPO_APP_SCHEME || '').trim();
const resolvedScheme = schemeOverride || appEnvironmentConfig.scheme;

const mergeDeep = (base, override) => {
    if (override == null) return base;
    if (Array.isArray(base) || Array.isArray(override)) return override;
    if (typeof base !== 'object' || typeof override !== 'object') return override;

    const next = { ...base };
    for (const [key, value] of Object.entries(override)) {
        if (value === undefined) continue;
        next[key] = Object.prototype.hasOwnProperty.call(base, key) ? mergeDeep(base[key], value) : value;
    }
    return next;
};

const syncTuningJson = (
    process.env.EXPO_PUBLIC_HALOHIVE_SYNC_TUNING_JSON ||
    process.env.HALOHIVE_SYNC_TUNING_JSON ||
    ''
).trim();

// Web voice model packs (Kokoro WASM) are download-on-demand. Expo "public" env vars are embedded
// at bundle time, so we provide a default mapping that can be overridden in env.
//
// Override points:
// - EXPO_PUBLIC_HALOHIVE_MODEL_PACK_MANIFESTS (full JSON mapping)
// - EXPO_PUBLIC_HALOHIVE_MODEL_PACKS_REPO + EXPO_PUBLIC_HALOHIVE_MODEL_PACKS_TAG (convenience)
// There is no default repo: without one, no model pack is downloadable.
const defaultModelPacksRepo = (process.env.EXPO_PUBLIC_HALOHIVE_MODEL_PACKS_REPO || '').trim();
const defaultModelPacksTag = (process.env.EXPO_PUBLIC_HALOHIVE_MODEL_PACKS_TAG || 'model-packs').trim();
if (!process.env.EXPO_PUBLIC_HALOHIVE_MODEL_PACK_MANIFESTS && defaultModelPacksRepo) {
    process.env.EXPO_PUBLIC_HALOHIVE_MODEL_PACK_MANIFESTS = JSON.stringify({
        "kokoro-82m-v1.0-onnx-q8-wasm": `https://github.com/${defaultModelPacksRepo}/releases/download/${defaultModelPacksTag}/kokoro-82m-v1.0-onnx-q8-wasm__manifest.json`,
    });
}

// The app ships as a web app / installable PWA only. The PWA manifest, icons and service worker
// live in `public/` (generated by `scripts/pwa/generatePwaIcons.mjs`) and are wired up in
// `sources/app/+html.tsx`.
const baseExpoConfig = {
        name,
        slug,
        version: versionOverride || packageJsonVersion || "0.1.0",
        orientation: "default",
        icon: "./sources/assets/images/icon.png",
        scheme: resolvedScheme,
        userInterfaceStyle: "automatic",
        web: {
            bundler: "metro",
            output: "single",
            favicon: "./public/icons/favicon.png",
            name: "haloHive",
            shortName: "haloHive",
            backgroundColor: "#090a17",
            themeColor: "#f5b942",
        },
        plugins: [
            [
                "expo-router",
                {
                    root: "./sources/app"
                }
            ],
        ],
        experiments: {
            typedRoutes: true
        },
        extra: {
            router: {
                root: "./sources/app"
            },
            app: {
                // `variant` is used by the JS app runtime for environment-specific guidance and lanes.
                variant: appVariantOverride || appVariant,
                identityVariant: appIdentityVariant,
                postHogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY || process.env.EXPO_PUBLIC_POSTHOG_API_KEY,
                ...(syncTuningJson ? { syncTuningJson } : {})
            }
        },
};

let localExpoOverrides = null;
if (typeof appLocalConfigModule === 'function') {
    localExpoOverrides = appLocalConfigModule({ variant: appVariant, baseConfig: { expo: baseExpoConfig } });
} else if (appLocalConfigModule && typeof appLocalConfigModule === 'object') {
    localExpoOverrides = appLocalConfigModule;
}
if (localExpoOverrides && typeof localExpoOverrides === 'object' && 'expo' in localExpoOverrides) {
    localExpoOverrides = localExpoOverrides.expo;
}

export default {
    expo: localExpoOverrides && typeof localExpoOverrides === 'object'
        ? mergeDeep(baseExpoConfig, localExpoOverrides)
        : baseExpoConfig,
};
