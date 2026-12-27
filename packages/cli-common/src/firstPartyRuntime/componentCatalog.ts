import {
  getReleaseRingCatalogEntry,
  type PublicReleaseRingId,
} from '@halohive/release-runtime/releaseRings';

import type { FirstPartyRuntimeKind } from './runtimeKinds.js';

export const FIRST_PARTY_COMPONENT_IDS = [
  'halohive-cli',
  'halohive-daemon',
  'halohive-server',
  'hstack',
  'halohive-memory-runtime',
  'halohive-difftastic',
] as const;

export type FirstPartyComponentId = (typeof FIRST_PARTY_COMPONENT_IDS)[number];

export interface FirstPartyComponentCatalogEntry {
  id: FirstPartyComponentId;
  runtimeKind: FirstPartyRuntimeKind;
  executableBaseName: string;
  releaseProductName: string;
  rollingReleasePrefix: string;
  installRootName: string;
  retainVersions: number;
  nodeEntrypointRelativePath: string | null;
  binaryRelativePath: string;
  installShims: readonly string[];
  installShimOverrides?: Partial<Record<PublicReleaseRingId, readonly string[]>>;
  prefersManagedNodeFallback: boolean;
}

export interface FirstPartyComponentPublicReleaseVariant {
  channel: PublicReleaseRingId;
  releaseTag: string;
  installRootName: string;
  installShims: readonly string[];
}

const SHARED_VERSION_RETENTION = 2;

export const firstPartyComponentCatalog = {
  'halohive-cli': {
    id: 'halohive-cli',
    runtimeKind: 'binary',
    executableBaseName: 'halohive',
    releaseProductName: 'halohive',
    rollingReleasePrefix: 'cli',
    installRootName: 'cli',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: 'package-dist/index.mjs',
    binaryRelativePath: 'halohive',
    installShims: ['hh'],
    installShimOverrides: {
      preview: ['hprev'],
      publicdev: ['hdev'],
    },
    prefersManagedNodeFallback: false,
  },
  'halohive-daemon': {
    id: 'halohive-daemon',
    runtimeKind: 'node-runtime-payload',
    executableBaseName: 'halohive',
    releaseProductName: 'halohive',
    rollingReleasePrefix: 'cli',
    installRootName: 'cli',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: 'package-dist/index.mjs',
    binaryRelativePath: 'halohive',
    installShims: ['hh'],
    installShimOverrides: {
      preview: ['hprev'],
      publicdev: ['hdev'],
    },
    prefersManagedNodeFallback: true,
  },
  'halohive-server': {
    id: 'halohive-server',
    runtimeKind: 'binary',
    executableBaseName: 'halohive-server',
    releaseProductName: 'halohive-server',
    rollingReleasePrefix: 'server',
    installRootName: 'server',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: null,
    binaryRelativePath: 'halohive-server',
    installShims: ['halohive-server'],
    prefersManagedNodeFallback: false,
  },
  hstack: {
    id: 'hstack',
    runtimeKind: 'binary',
    executableBaseName: 'hstack',
    releaseProductName: 'hstack',
    rollingReleasePrefix: 'stack',
    installRootName: 'stack',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: null,
    binaryRelativePath: 'hstack',
    installShims: ['hstack'],
    prefersManagedNodeFallback: false,
  },
  'halohive-memory-runtime': {
    id: 'halohive-memory-runtime',
    runtimeKind: 'node-runtime-payload',
    executableBaseName: 'halohive-memory-runtime',
    releaseProductName: 'halohive-memory-runtime',
    rollingReleasePrefix: 'cli',
    installRootName: 'memory-runtime',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: 'node_modules/@huggingface/transformers/dist/transformers.node.mjs',
    binaryRelativePath: '',
    installShims: [],
    prefersManagedNodeFallback: false,
  },
  'halohive-difftastic': {
    id: 'halohive-difftastic',
    runtimeKind: 'binary',
    executableBaseName: 'difft',
    releaseProductName: 'halohive-difftastic',
    rollingReleasePrefix: 'cli',
    installRootName: 'difftastic',
    retainVersions: SHARED_VERSION_RETENTION,
    nodeEntrypointRelativePath: null,
    binaryRelativePath: 'difft',
    installShims: [],
    prefersManagedNodeFallback: false,
  },
} as const satisfies Record<FirstPartyComponentId, FirstPartyComponentCatalogEntry>;

export function getFirstPartyComponentCatalogEntry(
  componentId: FirstPartyComponentId,
): FirstPartyComponentCatalogEntry {
  const entry = firstPartyComponentCatalog[componentId];
  if (!entry) {
    throw new Error(`Unknown first-party component: ${String(componentId)}`);
  }
  return entry;
}

export function listFirstPartyComponentCatalogEntries(): readonly FirstPartyComponentCatalogEntry[] {
  return FIRST_PARTY_COMPONENT_IDS.map((componentId) => firstPartyComponentCatalog[componentId]);
}

export function resolveFirstPartyComponentPublicReleaseVariant(params: Readonly<{
  componentId: FirstPartyComponentId;
  channel: PublicReleaseRingId;
}>): FirstPartyComponentPublicReleaseVariant {
  const entry = getFirstPartyComponentCatalogEntry(params.componentId);
  const ring = getReleaseRingCatalogEntry(params.channel);
  const suffix = ring.rollingReleaseSuffix;
  if (!suffix) {
    throw new Error(`Public release ring ${params.channel} does not define a rolling release suffix`);
  }

  const defaultInstallShims = params.channel === 'stable' || entry.installShims.length === 0
    ? entry.installShims
    : [`${entry.executableBaseName}-${suffix}`];

  return {
    channel: params.channel,
    releaseTag: `${entry.rollingReleasePrefix}-${suffix}`,
    installRootName: params.channel === 'stable' ? entry.installRootName : `${entry.installRootName}-${suffix}`,
    installShims: entry.installShimOverrides?.[params.channel] ?? defaultInstallShims,
  };
}
