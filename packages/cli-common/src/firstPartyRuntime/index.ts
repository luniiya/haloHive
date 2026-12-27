export { PUBLIC_RELEASE_RING_IDS } from '@halohive/release-runtime/releaseRings';

export {
  FIRST_PARTY_RUNTIME_KINDS,
  isFirstPartyRuntimeKind,
} from './runtimeKinds.js';
export type { FirstPartyRuntimeKind } from './runtimeKinds.js';

export {
  FIRST_PARTY_COMPONENT_IDS,
  firstPartyComponentCatalog,
  getFirstPartyComponentCatalogEntry,
  listFirstPartyComponentCatalogEntries,
  resolveFirstPartyComponentPublicReleaseVariant,
} from './componentCatalog.js';
export type {
  FirstPartyComponentCatalogEntry,
  FirstPartyComponentId,
  FirstPartyComponentPublicReleaseVariant,
} from './componentCatalog.js';

export {
  resolveFirstPartyInstallLayout,
  resolveFirstPartyVersionInstallPath,
} from './installLayout.js';
export type { FirstPartyInstallLayout } from './installLayout.js';

export { resolveRetainedVersionIds } from './retentionPolicy.js';
export type { FirstPartyRetentionResolution } from './retentionPolicy.js';

export { resolveInstalledFirstPartyComponentPaths } from './resolveInstalledComponentPaths.js';
export {
  validateDesktopBundleId,
  resolveDesktopResourceOwnershipPath,
  readDesktopResourceOwnership,
  recordDesktopResourceUse,
  releaseDesktopResourceUse,
  withDesktopResourceOwnership,
} from './desktopResourceOwnership.js';
export type { DesktopResourceOwnership } from './desktopResourceOwnership.js';
export { uninstallManagedFirstPartyComponent, uninstallDesktopOwnedCli } from './uninstallManagedFirstPartyComponent.js';
export type { UninstallManagedFirstPartyComponentResult } from './uninstallManagedFirstPartyComponent.js';
export { doesCliLauncherUseInstallation } from './managedCliShimInstall.js';
export type { InstalledFirstPartyComponentPaths } from './resolveInstalledComponentPaths.js';
export { resolveJunctionFreeCurrentPath } from './resolveJunctionFreeCurrentPath.js';
export {
  isSelfContainedCliBinary,
  resolveInstalledCliRuntimeRootPath,
  resolveSelfContainedCliRuntimeRootPath,
} from './resolveSelfContainedCliRuntimeRoot.js';
export {
  readInstalledVersionMarkers,
  readInstalledVersionMarkersSync,
  writeInstalledVersionMarker,
} from './versionMarkers.js';
export {
  readDefaultManagedReleaseChannel,
  readDefaultManagedReleaseChannelSync,
  resolveDefaultManagedReleaseChannelStatePath,
  writeDefaultManagedReleaseChannel,
} from './defaultReleaseChannelState.js';
export {
  readHaloHiveCliChoiceSync,
  resolveHaloHiveCliChoiceStatePath,
  writeHaloHiveCliChoice,
} from './halohiveCliChoice.js';
export type { HaloHiveCliChoice } from './halohiveCliChoice.js';
export { describeHaloHiveCliOrigin } from './halohiveCliOrigin.js';
export type { HaloHiveCliOrigin } from './halohiveCliOrigin.js';
export {
  DAEMON_SERVICE_MANAGED_CLI_RELEASE_CHANNEL_ENV_KEYS,
  STANDARD_MANAGED_CLI_RELEASE_CHANNEL_ENV_KEYS,
  resolveManagedCliReleaseChannel,
  resolveManagedCliReleaseChannelSync,
  resolveManagedCliToolNameForRing,
} from './resolveManagedCliReleaseChannel.js';
export type {
  ManagedCliReleaseChannelMarkerFallback,
  ManagedCliReleaseChannelSource,
  ManagedCliToolName,
  ResolvedManagedCliReleaseChannel,
} from './resolveManagedCliReleaseChannel.js';
export {
  prepareFirstPartyComponentPayloadFromGitHubRelease,
  resolveFirstPartyComponentRelease,
} from './prepareFirstPartyComponentPayloadFromGitHubRelease.js';
export type {
  FirstPartyReleaseArtifactSource,
  PreparedFirstPartyComponentPayload,
  ResolvedFirstPartyComponentRelease,
} from './prepareFirstPartyComponentPayloadFromGitHubRelease.js';
export { extractReleasePayloadRootFromArchive } from './extractReleasePayloadRootFromArchive.js';

export { listInstalledVersionIdsNewestFirst } from './listInstalledVersionIdsNewestFirst.js';
export { installVersionedPayload } from './installVersionedPayload.js';
export { promoteVersionedPayload } from './promoteVersionedPayload.js';
export type { FirstPartyPayloadPromotionResult } from './promoteVersionedPayload.js';

export { pruneRetainedVersions } from './pruneRetainedVersions.js';
export type { FirstPartyPruneRetainedVersionsResult } from './pruneRetainedVersions.js';

export {
  FirstPartyPayloadMutationLockError,
  withFirstPartyActivationLock,
  withFirstPartyPayloadMutationLock,
} from './withFirstPartyPayloadMutationLock.js';
export {
  ManagedCliUpdateError,
  readLastCliUpdateResult,
  runManagedCliUpdate,
  watchLastCliUpdateResult,
} from './runManagedCliUpdate.js';
export type {
  ManagedCliUpdateParams,
  ManagedCliUpdateResult,
  ManagedCliUpdateRestart,
} from './runManagedCliUpdate.js';

export {
  formatPinnedDaemonServiceRestartCommand,
  planServiceDaemonsRestartAfterCliUpdate,
} from './serviceDaemonsToRestartAfterCliUpdate.js';
export type {
  ServiceDaemonBeforeCliUpdate,
  ServiceDaemonsRestartAfterCliUpdatePlan,
} from './serviceDaemonsToRestartAfterCliUpdate.js';

export { syncInstalledFirstPartyShims } from './syncInstalledFirstPartyShims.js';
export type { SyncInstalledFirstPartyShimsResult } from './syncInstalledFirstPartyShims.js';
export { resolveDesiredShimTargets } from './resolveDesiredShimTargets.js';
export type { DesiredFirstPartyShimTarget } from './resolveDesiredShimTargets.js';
export {
  checkRelayRuntimeHealth,
  resolveConfiguredRelayRuntimeBinaryOverride,
  resolveConfiguredRelayRuntimePaths,
  normalizeRelayRuntimeStatus,
  resolveRelayRuntimeDefaults,
} from './relayRuntime.js';
export type {
  RelayRuntimeConfiguredPaths,
  RelayRuntimeDefaults,
  RelayRuntimeHealthResult,
  RelayRuntimeNormalizedStatus,
} from './relayRuntime.js';

export {
  appendPrismaSqliteConnectionParams,
  DEFAULT_PRISMA_SQLITE_BUSY_TIMEOUT_MS,
  DEFAULT_SERVER_LIGHT_SQLITE_CONNECTION_LIMIT,
  applyEnvOverridesToEnvText,
  parseEnvText,
  renderPrismaCompatibleSqliteDatabaseUrl,
  renderSelfHostServerEnvText,
  resolveSelfHostServerMigrationPlan,
  resolveServerMigrationsEnabled,
  resolvePrismaSqliteDatabaseUrlOptionsFromEnv,
  resolveServerLightSqliteDatabaseUrlOptionsFromEnv,
  resolvePrismaSqliteDatabaseFilePath,
  readPrismaSqliteConnectionParams,
} from './selfHostServerEnv.js';
export type { PrismaSqliteDatabaseUrlOptions, SelfHostServerMigrationPlan } from './selfHostServerEnv.js';

export {
  SERVER_RUNTIME_DIRECTORY_ENTRY_NAMES,
  assertPackagedServerRuntimeClosure,
  relocateServerRuntimeArtifactClosure,
  resolveManagedServerRuntimePaths,
  resolveServerRuntimeExecutableNames,
  resolveServerRuntimePayloadRootFromBinaryPath,
} from './serverRuntimeArtifactLayout.js';

export { installOrUpdateRelayRuntimeLocal } from './relayRuntimeInstall.js';

export {
  HALOHIVE_DESKTOP_PATH_MARKER_LINE,
  HALOHIVE_DESKTOP_WINDOWS_PATH_MOVES_VARIABLE,
  HALOHIVE_DESKTOP_WINDOWS_PATH_PROVENANCE_VARIABLE,
  ensureHaloHiveCliPathExposure,
  removeHaloHiveCliPathExposure,
  renderHaloHiveCliPathExportLine,
  resolveForeignHaloHiveCli,
  resolveHaloHiveCliSearchPath,
  resolveTerminalHaloHiveCli,
} from './ensureHaloHiveCliPathExposure.js';
export type {
  HaloHiveCliPathExposureResult,
  HaloHiveCliPathRemovalResult,
  TerminalHaloHiveCli,
} from './ensureHaloHiveCliPathExposure.js';
export { FirstPartyAcquisitionError, readAcquisitionFailureCause, redactAcquisitionDiagnostic } from './acquisitionProgress.js';
export type { FirstPartyAcquisitionOptions } from './acquisitionProgress.js';
export * from './desktopInstallations.js';
