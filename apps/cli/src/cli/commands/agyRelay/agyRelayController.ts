import { relayImageMeta } from './agyRelayMedia';
import { open } from 'node:fs/promises';
import { consumeDuplicate, extractUserRequest, parseStep, plannerCalls, relayUsage, type RelayToolCall, textHash, type RelayState } from './agyRelayModel';

export type RelayControllerOptions = {
  transcriptPath: string;
  state: RelayState;
  saveState: (state: RelayState) => Promise<void>;
  sendUser: (text: string, localId: string) => Promise<void>;
  sendTool: (call: RelayToolCall, meta?: Record<string, unknown>) => Promise<void>;
  sendUsage?: (usage: NonNullable<ReturnType<typeof relayUsage>>) => void;
  sendAssistant: (text: string, localId: string) => Promise<void>;
  setThinking: (thinking: boolean) => void;
  inject: (text: string) => Promise<void>;
  now?: () => number;
};

export function createAgyRelayController(options: RelayControllerOptions) {
  let offset = 0;
  let identity = '';
  let checkpoint = Buffer.alloc(0);
  let currentPoll: Promise<void> | null = null;
  let inputQueue: Promise<void> = Promise.resolve();
  const injected: { hash: string; time: number }[] = Array.isArray(options.state.injectedHashes) ? options.state.injectedHashes.filter(entry => entry && typeof entry.hash === 'string' && typeof entry.time === 'number' && nowValue(entry.time)) : [];
  options.state.injectedHashes = injected;
  function nowValue(value: number): boolean { return Number.isFinite(value); }
  const now = options.now ?? Date.now;
  const pollOnce = async () => {
    await inputQueue;
    let file;
    try { file = await open(options.transcriptPath, 'r'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    try {
      const stat = await file.stat();
      const nextIdentity = `${stat.dev}:${stat.ino}`;
      if (identity !== nextIdentity || stat.size < offset) { identity = nextIdentity; offset = 0; checkpoint = Buffer.alloc(0); }
      if (checkpoint.length && offset >= checkpoint.length) {
        const check = Buffer.alloc(checkpoint.length);
        const result = await file.read(check, 0, check.length, offset - check.length);
        if (result.bytesRead !== check.length || !check.equals(checkpoint)) { offset = 0; checkpoint = Buffer.alloc(0); }
      }
      if (stat.size <= offset) return;
      const buffer = Buffer.alloc(stat.size - offset);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, offset);
      let start = 0;
      while (start < bytesRead) {
        const end = buffer.indexOf(10, start);
        if (end < 0 || end >= bytesRead) break;
        const step = parseStep(buffer.subarray(start, end).toString('utf8'));
        if (step && step.step_index > options.state.lastStepIndex) {
          const savedInjected = injected.slice();
          const localId = `agy-relay-${options.state.conversationId}-${step.step_index}`;
          try {
          if (step.type === 'USER_INPUT' && step.source === 'USER_EXPLICIT' && typeof step.content === 'string') {
            const blocks = [...step.content.matchAll(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/g)];
            const requests = blocks.length ? blocks.map(block => block[1].trim()) : [extractUserRequest(step.content)];
            const text = requests.filter(request => request && !consumeDuplicate(injected, request, now())).join('\n\n');
            if (text) await options.sendUser(text, localId);
            options.setThinking(true);
          } else if (step.type === 'PLANNER_RESPONSE' && step.source === 'MODEL') {
            const usage = relayUsage(step, localId);
            if (usage) options.sendUsage?.(usage);
            const text = typeof step.content === 'string' ? step.content.trim() : '';
            if (text) await options.sendAssistant(text, localId);
            for (const call of plannerCalls(step, localId)) {
              await options.sendTool(call, await relayImageMeta(options.state, call));
            }
            const status = typeof step.status === 'string' ? step.status.toUpperCase() : '';
            options.setThinking(!/(?:^|_)(COMPLETED|DONE|FINISHED|SUCCESS|FAILED|CANCELLED)$/.test(status));
          }
          const previous = options.state.lastStepIndex;
          options.state.lastStepIndex = step.step_index;
          try { await options.saveState(options.state); } catch (error) { options.state.lastStepIndex = previous; throw error; }
          } catch (error) { injected.splice(0, injected.length, ...savedInjected); throw error; }
        }
        offset += end + 1 - start;
        start = end + 1;
      }
      if (offset > 0) {
        checkpoint = Buffer.alloc(Math.min(offset, 128));
        await file.read(checkpoint, 0, checkpoint.length, offset - checkpoint.length);
      }
    } finally { await file.close(); }
  };
  return {
    poll(): Promise<void> {
      if (!currentPoll) currentPoll = pollOnce().finally(() => { currentPoll = null; });
      return currentPoll;
    },
    inject(text: string): Promise<void> {
      const job = inputQueue.then(async () => {
        await options.inject(text);
        const timestamp = now();
        for (let i = injected.length - 1; i >= 0; i--) if (timestamp - injected[i].time > 120_000) injected.splice(i, 1);
        injected.push({ hash: textHash(text), time: timestamp });
        await options.saveState(options.state);
        options.setThinking(true);
      });
      inputQueue = job.catch(() => {});
      return job;
    },
    async drain(): Promise<void> { await inputQueue; await currentPoll; },
  };
}
