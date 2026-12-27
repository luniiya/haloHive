// Packs the CLI (`npm pack`, workspace packages bundled) to one file the server serves at
// /v1/cli/package.tgz, which `curl <server>/install.sh | sh` installs.
//   node apps/cli/scripts/packForServer.mjs --out <path/to/hh-cli.tgz>
import fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { packTarball } from './packTarball.mjs';

const { values } = parseArgs({ options: { out: { type: 'string' } }, strict: true });
if (!values.out) {
  console.error('usage: packForServer.mjs --out <path/to/hh-cli.tgz>');
  process.exit(2);
}

const out = resolve(values.out);
const workDir = join(dirname(out), `.pack-${process.pid}`);
fs.mkdirSync(workDir, { recursive: true });
try {
  const { tarballPath } = packTarball({ destDir: workDir, npmCacheDir: join(dirname(out), '.npm-cache') });
  fs.renameSync(tarballPath, out); // same directory tree, so the swap is atomic
  console.log(`[cli:pack] ${out} (${Math.round(fs.statSync(out).size / 1e6)} MB)`);
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}
