import { buildUpdateItemId, type UpdateItem } from './updateItem';

/** Which owner the "This app" row speaks for, and so which one its action runs. */
export type AppUpdateChannel = 'native-store' | 'web-ui' | 'ota' | 'none';

export type AppUpdateFacts = Readonly<{
    platformOs: string;
    title: string;
    native: Readonly<{ updateUrl: string | null; required: boolean }>;
    webUiUpdateAvailable: boolean;
    ota: Readonly<{ isDownloading: boolean; downloadProgress: number | null; isUpdatePending: boolean }>;
}>;

export type AppUpdateItemModel = Readonly<{ channel: AppUpdateChannel; item: UpdateItem }>;

const BASE: Omit<UpdateItem, 'title'> = {
    id: buildUpdateItemId('app', { kind: 'app' }),
    subject: { kind: 'app' },
    machineId: null,
    currentVersion: null,
    latestVersion: null,
    state: 'upToDate',
    progressPercent: null,
    step: null,
    managedBy: 'halohive',
    action: { kind: 'none' },
    failure: null,
    skipped: false,
};

function wholePercent(fraction: number | null): number | null {
    if (fraction == null || !Number.isFinite(fraction)) return null;
    return Math.max(0, Math.min(100, Math.floor(fraction * 100)));
}

/**
 * The "This app" row (R13 (e)): one classification over the app's update owners, in the order they
 * can apply - a required store update, a store update, a newer web build, an OTA bundle. Release notes are not updates and are not an input.
 */
export function buildAppUpdateItem(facts: AppUpdateFacts): AppUpdateItemModel {
    const base: UpdateItem = { ...BASE, title: facts.title };

    if (facts.native.required) {
        return {
            channel: 'native-store',
            item: { ...base, state: 'required', action: facts.native.updateUrl ? { kind: 'run', verb: 'store' } : { kind: 'none' } },
        };
    }
    if (facts.native.updateUrl) {
        return { channel: 'native-store', item: { ...base, state: 'available', action: { kind: 'run', verb: 'store' } } };
    }
    if (facts.platformOs === 'web' && facts.webUiUpdateAvailable) {
        return { channel: 'web-ui', item: { ...base, state: 'available', action: { kind: 'run', verb: 'reload' } } };
    }
    if (facts.ota.isDownloading) {
        return {
            channel: 'ota',
            item: { ...base, state: 'running', step: 'downloading', progressPercent: wholePercent(facts.ota.downloadProgress) },
        };
    }
    if (facts.ota.isUpdatePending) {
        return { channel: 'ota', item: { ...base, state: 'ready', action: { kind: 'run', verb: 'restart' } } };
    }
    return { channel: 'none', item: base };
}
