#!/usr/bin/env node
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { homedir, platform, arch, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

import { resolveServerReleaseAssets, resolveUiWebReleaseAssets } from '../src/releaseAssets.mjs';
import { extractReleaseArchiveIntoCache } from '../src/archiveCache.mjs';
import { resolveRunnerCacheRoot, resolveServerRunnerTarget } from '../src/target.mjs';
import { parseRunnerInvocation } from '../src/runnerConfig.mjs';
import { downloadVerifiedReleaseAssetBundle } from '@halohive/release-runtime/verifiedDownload';
import { fetchGitHubReleaseByTag } from '@halohive/release-runtime/github';

function fail(msg) {
  process.stderr.write(`[halohive-server] ${msg}\n`);
  process.exit(1);
}

function resolveTarget() {
  try {
    return resolveServerRunnerTarget({ platform: platform(), arch: arch() });
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
}

function cacheRoot() {
  return resolveRunnerCacheRoot({ platform: platform(), homedir: homedir(), env: process.env });
}

async function pathExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const parsed = parseRunnerInvocation(process.argv.slice(2));
  const { serverTag: tag, uiWebTag, withUiWeb, positionals } = parsed;

  const target = resolveTarget();
  const githubRepo = String(process.env.HALOHIVE_GITHUB_REPO ?? '').trim();
  if (!githubRepo) fail('No release source configured. Set HALOHIVE_GITHUB_REPO to the owner/repo that publishes haloHive releases.');

  const release = await fetchGitHubReleaseByTag({
    githubRepo,
    tag,
    userAgent: 'halohive-server-runner',
    githubToken: String(process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? ''),
  });
  const assets = resolveServerReleaseAssets({ release, os: target.os, arch: target.arch });

  const pubkeyPath = new URL('../assets/halohive-release.pub', import.meta.url);
  const pubkeyFile = await readFile(pubkeyPath, 'utf-8');

  const tmp = join(tmpdir(), `halohive-server-${process.pid}-${Date.now()}`);
  await mkdir(tmp, { recursive: true });
  try {
    const cacheDir = join(cacheRoot(), 'halohive', 'server', tag, assets.version, `${target.os}-${target.arch}`);
    await mkdir(cacheDir, { recursive: true });
    const artifactStem = `halohive-server-v${assets.version}-${target.os}-${target.arch}`;
    const serverDir = join(cacheDir, artifactStem);
    const serverBin = join(serverDir, target.exeName);

    if (!(await pathExists(serverBin))) {
      const downloaded = await downloadVerifiedReleaseAssetBundle({
        bundle: {
          version: assets.version,
          archive: assets.tarball,
          checksums: assets.checksums,
          checksumsSig: assets.checksumsSig,
        },
        destDir: tmp,
        pubkeyFile,
        userAgent: 'halohive-server-runner',
      });

      await extractReleaseArchiveIntoCache({
        archiveName: downloaded.archiveName,
        archivePath: downloaded.archivePath,
        cacheDir,
      });
    }

    if (!(await pathExists(serverBin))) {
      fail(`Extracted server binary not found at ${serverBin}`);
    }

    const childEnv = { ...process.env };
    if (withUiWeb && !String(process.env.HALOHIVE_SERVER_UI_DIR ?? '').trim() && uiWebTag) {
      const uiRelease = await fetchGitHubReleaseByTag({
        githubRepo,
        tag: uiWebTag,
        userAgent: 'halohive-server-runner',
        githubToken: String(process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? ''),
      });
      const uiAssets = resolveUiWebReleaseAssets({ release: uiRelease });
      const uiCacheDir = join(cacheRoot(), 'halohive', 'ui-web', uiWebTag, uiAssets.version, 'web-any');
      await mkdir(uiCacheDir, { recursive: true });
      const uiStem = `halohive-ui-web-v${uiAssets.version}-web-any`;
      const uiDir = join(uiCacheDir, uiStem);
      const uiIndex = join(uiDir, 'index.html');

      if (!(await pathExists(uiIndex))) {
        const uiDownloaded = await downloadVerifiedReleaseAssetBundle({
          bundle: {
            version: uiAssets.version,
            archive: uiAssets.tarball,
            checksums: uiAssets.checksums,
            checksumsSig: uiAssets.checksumsSig,
          },
          destDir: tmp,
          pubkeyFile,
          userAgent: 'halohive-server-runner',
        });

        await extractReleaseArchiveIntoCache({
          archiveName: uiDownloaded.archiveName,
          archivePath: uiDownloaded.archivePath,
          cacheDir: uiCacheDir,
        });
      }

      if (!(await pathExists(uiIndex))) {
        fail(`Extracted ui web bundle not found at ${uiIndex}`);
      }

      childEnv.HALOHIVE_SERVER_UI_DIR = uiDir;
    } else if (withUiWeb && !String(process.env.HALOHIVE_SERVER_UI_DIR ?? '').trim()) {
      const embeddedUiDir = join(serverDir, 'ui-web', 'current');
      const embeddedUiIndex = join(embeddedUiDir, 'index.html');
      if (!(await pathExists(embeddedUiIndex))) {
        fail(`Embedded ui web bundle not found at ${embeddedUiIndex}`);
      }
      childEnv.HALOHIVE_SERVER_UI_DIR = embeddedUiDir;
    }

    const child = spawn(serverBin, positionals, { stdio: 'inherit', env: childEnv });
    child.on('exit', (code, signal) => {
      if (signal) process.kill(process.pid, signal);
      process.exit(code ?? 1);
    });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
