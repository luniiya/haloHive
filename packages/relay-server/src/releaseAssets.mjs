import { resolveReleaseAssetBundle } from '@halohive/release-runtime/assets';

export function resolveServerReleaseAssets({ release, os, arch }) {
  const resolved = resolveReleaseAssetBundle({
    assets: release?.assets,
    product: 'halohive-server',
    os,
    arch,
    preferZipOnWindows: true,
  });
  return {
    version: resolved.version,
    tarball: resolved.archive,
    checksums: resolved.checksums,
    checksumsSig: resolved.checksumsSig,
  };
}

export function resolveUiWebReleaseAssets({ release }) {
  const resolved = resolveReleaseAssetBundle({
    assets: release?.assets,
    product: 'halohive-ui-web',
    os: 'web',
    arch: 'any',
    preferZipOnWindows: false,
  });
  return {
    version: resolved.version,
    tarball: resolved.archive,
    checksums: resolved.checksums,
    checksumsSig: resolved.checksumsSig,
  };
}
