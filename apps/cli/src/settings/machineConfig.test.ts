import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  parseMachineConfig,
  readTerminalEnabled,
  resolveMachineConfigPath,
  terminalChoiceMade,
  terminalEnabled,
  withTerminalEnabled,
  writeTerminalEnabled,
} from './machineConfig';

describe('resolveMachineConfigPath', () => {
  it('uses ~/.config/halohive/config.toml, XDG_CONFIG_HOME, or HALOHIVE_CONFIG_FILE', () => {
    expect(resolveMachineConfigPath({}, '/home/a')).toBe('/home/a/.config/halohive/config.toml');
    expect(resolveMachineConfigPath({ XDG_CONFIG_HOME: '/x' }, '/home/a')).toBe('/x/halohive/config.toml');
    expect(resolveMachineConfigPath({ HALOHIVE_CONFIG_FILE: '/c.toml' }, '/home/a')).toBe('/c.toml');
  });
});

describe('terminal access', () => {
  it('is off without a file, with a broken file, or with a non-boolean value', () => {
    expect(parseMachineConfig(null).terminal.enabled).toBe(false);
    expect(parseMachineConfig('[terminal\nenabled = true').terminal.enabled).toBe(false);
    expect(parseMachineConfig('[terminal]\nenabled = "yes"').terminal.enabled).toBe(false);
  });

  it('is on only when the file says so', () => {
    expect(parseMachineConfig('[terminal]\nenabled = true').terminal.enabled).toBe(true);
  });

  it('lets HALOHIVE_DAEMON_TERMINAL_ENABLED override the file both ways', () => {
    const on = parseMachineConfig('[terminal]\nenabled = true');
    const off = parseMachineConfig(null);
    expect(terminalEnabled({ HALOHIVE_DAEMON_TERMINAL_ENABLED: '0' }, on)).toBe(false);
    expect(terminalEnabled({ HALOHIVE_DAEMON_TERMINAL_ENABLED: '1' }, off)).toBe(true);
    expect(terminalEnabled({}, on)).toBe(true);
  });

  it('withTerminalEnabled keeps other keys and round-trips', () => {
    const text = withTerminalEnabled('[other]\nx = 1\n[terminal]\nshell = "fish"\n', true);
    expect(parseMachineConfig(text).terminal.enabled).toBe(true);
    expect(text).toContain('x = 1');
    expect(text).toContain('shell = "fish"');
    expect(parseMachineConfig(withTerminalEnabled(text, false)).terminal.enabled).toBe(false);
  });

  it('writes the file and reports that a choice was made', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hh-config-'));
    const env = { XDG_CONFIG_HOME: dir };
    expect(terminalChoiceMade(env)).toBe(false);
    const path = writeTerminalEnabled(true, env);
    expect(path).toBe(join(dir, 'halohive', 'config.toml'));
    expect(readTerminalEnabled(env)).toBe(true);
    expect(terminalChoiceMade(env)).toBe(true);
    writeFileSync(path, readFileSync(path, 'utf8').replace('enabled = true', 'enabled = false'));
    expect(readTerminalEnabled(env)).toBe(false);
  });
});

describe('auto update', () => {
  it('is on by default and off only when the file or HALOHIVE_AUTO_UPDATE says so', async () => {
    const { autoUpdateEnabled } = await import('./machineConfig');
    expect(parseMachineConfig(null).update.auto).toBe(true);
    expect(parseMachineConfig('[update]\nauto = "no"').update.auto).toBe(true);
    expect(parseMachineConfig('[update]\nauto = false').update.auto).toBe(false);
    expect(autoUpdateEnabled({ HALOHIVE_AUTO_UPDATE: '0' }, parseMachineConfig(null))).toBe(false);
    expect(autoUpdateEnabled({}, parseMachineConfig('[update]\nauto = false'))).toBe(false);
  });
});

describe('agents order', () => {
  it('is empty (auto) by default and keeps only strings', () => {
    expect(parseMachineConfig(null).agents.order).toEqual([]);
    expect(parseMachineConfig('[agents]\norder = ["codex", 3, "claude"]').agents.order).toEqual(['codex', 'claude']);
  });
});
