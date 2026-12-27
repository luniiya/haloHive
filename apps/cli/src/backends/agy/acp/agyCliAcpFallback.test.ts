import { describe, expect, it } from 'vitest';

import { cpuInfoHasAvx, resolveAgyCliAcpFallback } from './agyCliAcpFallback';

const noAvx = 'processor\t: 0\nmodel name\t: Intel(R) Celeron(R) N5105\nflags\t\t: fpu sse4_1 sse4_2 aes\n';
const withAvx = 'processor\t: 0\nflags\t\t: fpu sse4_2 avx avx2\n';

const base = {
  platform: 'linux',
  arch: 'x64',
  cpuinfo: noAvx,
  envPath: '/usr/bin:/home/u/bin',
  homeDir: '/home/u',
  isExecutable: () => false,
};
const installed = (p: string) => p === '/home/u/.local/bin/agy';
const cli = { kind: 'cli', command: '/home/u/.local/bin/agy', args: ['acp'] };

describe('cpuInfoHasAvx', () => {
  it('finds avx only as a whole flag', () => {
    expect(cpuInfoHasAvx(withAvx)).toBe(true);
    expect(cpuInfoHasAvx(noAvx)).toBe(false);
    expect(cpuInfoHasAvx('flags\t: avx512f\n')).toBe(false);
  });
});

describe('resolveAgyCliAcpFallback', () => {
  it('uses the installed agy CLI on any CPU, so sessions share its login', () => {
    expect(resolveAgyCliAcpFallback({ ...base, cpuinfo: withAvx, isExecutable: installed })).toEqual(cli);
    expect(resolveAgyCliAcpFallback({ ...base, isExecutable: installed })).toEqual(cli);
    expect(resolveAgyCliAcpFallback({ ...base, platform: 'darwin', arch: 'arm64', cpuinfo: null, isExecutable: installed })).toEqual(cli);
  });

  it('keeps the managed server when forced or on other platforms', () => {
    expect(resolveAgyCliAcpFallback({ ...base, isExecutable: installed, forceManaged: true })).toEqual({ kind: 'none' });
    expect(resolveAgyCliAcpFallback({ ...base, platform: 'win32', isExecutable: installed })).toEqual({ kind: 'none' });
  });

  it('without the CLI keeps the managed server when the CPU can run it or is unknown', () => {
    expect(resolveAgyCliAcpFallback({ ...base, cpuinfo: withAvx })).toEqual({ kind: 'none' });
    expect(resolveAgyCliAcpFallback({ ...base, cpuinfo: null })).toEqual({ kind: 'none' });
    expect(resolveAgyCliAcpFallback({ ...base, arch: 'arm64' })).toEqual({ kind: 'none' });
    expect(resolveAgyCliAcpFallback({ ...base, platform: 'darwin' })).toEqual({ kind: 'none' });
  });

  it('uses agy from PATH first, then ~/.local/bin', () => {
    expect(resolveAgyCliAcpFallback({ ...base, isExecutable: (p) => p === '/home/u/bin/agy' || installed(p) }))
      .toEqual({ kind: 'cli', command: '/home/u/bin/agy', args: ['acp'] });
  });

  it('says to install the CLI when the CPU has no AVX and none is found', () => {
    const result = resolveAgyCliAcpFallback(base);
    expect(result.kind).toBe('missing');
    expect(result.kind === 'missing' && result.errorMessage).toContain('antigravity.google/cli/install.sh');
  });
});
