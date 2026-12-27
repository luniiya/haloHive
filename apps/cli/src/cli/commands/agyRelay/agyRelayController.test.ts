import { mkdir, readFile, mkdtemp, writeFile, appendFile, rm, rename } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAgyRelayController } from './agyRelayController';
import type { RelayState } from './agyRelayModel';

const dirs: string[] = [];
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))); });
describe('relay controller', () => {
  it('creates a viewable preview for a workspace PNG above the machine read limit', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:dir};
    const file = path.join(dir, 'large.png');
    const sharp = (await import('sharp')).default;
    await sharp({create:{width:4,height:4,channels:3,background:'red'}}).png().toFile(file);
    const { configuration } = await import('@/configuration');
    const { truncate, stat } = await import('node:fs/promises');
    await truncate(file, configuration.filesReadMaxBytes + 1);
    const tool_calls = [{name:'read_file',args:{Path:JSON.stringify(file)}}];
    await writeFile(transcriptPath, JSON.stringify({step_index:1,source:'MODEL',type:'PLANNER_RESPONSE',tool_calls}) + '\n');
    const sendTool = vi.fn();
    await createAgyRelayController({ transcriptPath, state, sendTool, sendAssistant:vi.fn(), sendUser:vi.fn(), saveState:vi.fn(), inject:vi.fn(), setThinking:vi.fn() }).poll();
    const [item] = sendTool.mock.calls[0][1].halohive.payload.media;
    expect(item.mimeType).toBe('image/webp');
    expect((await stat(path.join(dir, item.path))).size).toBeLessThan(configuration.filesReadMaxBytes);
    expect((await stat(file)).size).toBe(configuration.filesReadMaxBytes + 1);
  });
  it('relays batched reads with stable ids, preserving workspace paths and snapshotting external PNGs', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const root = path.join(dir, 'neon');
    await mkdir(root);
    const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:root};
    const outside = path.join(dir, 'shot.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    await writeFile(outside, png);
    const inside = path.join(root, 'shot.png');
    const tool_calls = [inside, outside, '/missing.png'].map(file => ({ name: 'read_file', args: { Path: JSON.stringify(file) } }));
    await writeFile(transcriptPath, JSON.stringify({step_index:361,source:'MODEL',type:'PLANNER_RESPONSE',status:'DONE',tool_calls}) + '\n');
    const sendAssistant = vi.fn();
    const sendTool = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const controller = createAgyRelayController({ transcriptPath, state, sendTool, sendAssistant, sendUser: vi.fn(), saveState: vi.fn(), inject: vi.fn(), setThinking: vi.fn() });
    await expect(controller.poll()).rejects.toThrow('offline');
    expect(state.lastStepIndex).toBe(-1);
    await controller.poll();
    await controller.poll();
    expect(sendAssistant).not.toHaveBeenCalled();
    expect(sendTool).toHaveBeenCalledTimes(4);
    expect(sendTool.mock.calls[0]).toEqual(sendTool.mock.calls[1]);
    expect(sendTool.mock.calls[1]).toEqual([expect.objectContaining({ type:'tool-call', name:'read_file', input:{ Path:inside }, callId:'agy-relay-c-361-tool-0' }), undefined]);
    const [call, meta] = sendTool.mock.calls[2];
    expect(meta.halohive.kind).toBe('session_media.v1');
    const [item] = meta.halohive.payload.media;
    expect(item.origin.toolCallId).toBe(call.callId);
    expect(item.path).toMatch(/^\.halohive\/media\//);
    expect(await readFile(path.join(root, item.path))).toEqual(png);
    expect(sendTool.mock.calls[3][1]).toBeUndefined();
    expect(state.lastStepIndex).toBe(361);
  });
  it('tails complete lines, deduplicates injected input, and handles replacement', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const transcriptPath = path.join(dir, 'transcript');
    const state: RelayState = { sessionId: 's', encryptionMode: 'plain', lastStepIndex: -1, tmuxTarget: 't', conversationId: 'c', path: dir };
    const sendUser = vi.fn(async () => {}), sendAssistant = vi.fn(async () => {}), saveState = vi.fn(async () => {}), inject = vi.fn(async () => {}), setThinking = vi.fn();
    const controller = createAgyRelayController({ transcriptPath, state, sendTool: vi.fn(), sendUser, sendAssistant, saveState, inject, setThinking });
    await controller.poll(); await controller.inject('hello');
    await writeFile(transcriptPath, JSON.stringify({step_index: 0, type:'USER_INPUT', source:'USER_EXPLICIT', content:'<USER_REQUEST>hello</USER_REQUEST>'}) + '\n' + '{');
    await controller.poll(); expect(sendUser).not.toHaveBeenCalled(); expect(state.lastStepIndex).toBe(0);
    await writeFile(transcriptPath, JSON.stringify({step_index: 1, type:'PLANNER_RESPONSE', source:'MODEL', content:'answer', status:'COMPLETED'}) + '\n');
    await rename(transcriptPath, transcriptPath + '.new'); await rename(transcriptPath + '.new', transcriptPath);
    // Force a new inode to model log rotation.
    await rename(transcriptPath, transcriptPath + '.old'); await writeFile(transcriptPath, JSON.stringify({step_index: 1, type:'PLANNER_RESPONSE', source:'MODEL', content:'answer', status:'COMPLETED'}) + '\n');
    await controller.poll(); expect(sendAssistant).toHaveBeenCalledWith('answer', 'agy-relay-c-1'); expect(setThinking).toHaveBeenLastCalledWith(false);
    await appendFile(transcriptPath, JSON.stringify({step_index: 2, type:'USER_INPUT', source:'USER_EXPLICIT', content:'new'}) + '\n');
    await controller.poll(); expect(sendUser).toHaveBeenCalledWith('new', 'agy-relay-c-2');
  });
  it('retries failed transcript writes without advancing state', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir); const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:dir};
    await writeFile(transcriptPath, JSON.stringify({step_index:0,source:'MODEL',type:'PLANNER_RESPONSE',content:'x'}) + '\n');
    const sendAssistant = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const controller = createAgyRelayController({ transcriptPath, state, sendTool: vi.fn(), sendAssistant, sendUser: vi.fn(), saveState: vi.fn(), inject: vi.fn(), setThinking: vi.fn() });
    await expect(controller.poll()).rejects.toThrow('offline'); expect(state.lastStepIndex).toBe(-1);
    await controller.poll(); expect(state.lastStepIndex).toBe(0); expect(sendAssistant).toHaveBeenCalledTimes(2);
  });
  it('only deduplicates successful injections and retains unmatched combined requests', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:dir};
    const sendUser = vi.fn(async () => {});
    const inject = vi.fn().mockRejectedValueOnce(new Error('tmux failed')).mockResolvedValue(undefined);
    const controller = createAgyRelayController({ transcriptPath, state, sendTool: vi.fn(), sendUser, sendAssistant: vi.fn(), saveState: vi.fn(), inject, setThinking: vi.fn() });
    await expect(controller.inject('failed')).rejects.toThrow('tmux failed');
    await controller.inject('sent');
    await writeFile(transcriptPath, JSON.stringify({step_index:0,source:'USER_EXPLICIT',type:'USER_INPUT',content:'<USER_REQUEST>sent</USER_REQUEST><USER_REQUEST>failed</USER_REQUEST>'}) + '\n');
    await controller.poll();
    expect(sendUser).toHaveBeenCalledWith('failed', 'agy-relay-c-0');
  });
  it('retries deduplication when saving the cursor fails', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:dir};
    const sendUser = vi.fn();
    const saveState = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('disk')).mockResolvedValue(undefined);
    const controller = createAgyRelayController({ transcriptPath, state, sendTool: vi.fn(), sendUser, sendAssistant: vi.fn(), saveState, inject: vi.fn(), setThinking: vi.fn() });
    await controller.inject('sent');
    await writeFile(transcriptPath, JSON.stringify({step_index:0,source:'USER_EXPLICIT',type:'USER_INPUT',content:'sent'}) + '\n');
    await expect(controller.poll()).rejects.toThrow('disk');
    await controller.poll(); expect(sendUser).not.toHaveBeenCalled(); expect(state.lastStepIndex).toBe(0);
  });

  it('restores recent injection hashes from state on restart', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agy-relay-')); dirs.push(dir);
    const transcriptPath = path.join(dir, 'log');
    const state: RelayState = {sessionId:'s',encryptionMode:'plain',lastStepIndex:-1,tmuxTarget:'t',conversationId:'c',path:dir};
    const sendUser = vi.fn();
    const opts = { transcriptPath, state, sendTool: vi.fn(), sendUser, sendAssistant: vi.fn(), saveState: vi.fn(), inject: vi.fn(), setThinking: vi.fn(), now: () => 1000 };
    await createAgyRelayController(opts).inject('sent');
    const restored = JSON.parse(JSON.stringify(state)) as RelayState;
    await writeFile(transcriptPath, JSON.stringify({step_index:0,source:'USER_EXPLICIT',type:'USER_INPUT',content:'sent'}) + '\n');
    await createAgyRelayController({ ...opts, state: restored }).poll();
    expect(sendUser).not.toHaveBeenCalled();
  });

});
