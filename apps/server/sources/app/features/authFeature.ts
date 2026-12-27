import { DEFAULT_AUTH_CAPABILITIES } from "@halohive/protocol";

import type { FeaturesPayloadDelta } from "./types";

// haloHive only has username/password + device-approval login. The legacy key challenge,
// mTLS, pairing and identity-provider flags stay in the payload shape (all off) until the
// protocol features schema drops them.
export function resolveAuthFeature(_env: NodeJS.ProcessEnv): FeaturesPayloadDelta {
    return {
        features: {
            auth: {
                mtls: { enabled: false },
                recovery: { providerReset: { enabled: false } },
                login: { keyChallenge: { enabled: false } },
                pairing: { desktopQrMobileScan: { enabled: false } },
                ui: { recoveryKeyReminder: { enabled: false } },
            },
        },
        capabilities: {
            auth: DEFAULT_AUTH_CAPABILITIES,
        },
    };
}
