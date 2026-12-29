import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { isChatWorkspaceSlug } from '@halohive/protocol';

import { resolveCommandOnPath } from '@/capabilities/snapshots/cliSnapshot';
import { readCredentials } from '@/persistence';
import { createChatWorkspaceHttpApi, type ChatWorkspaceApi } from './chatWorkspaceApi';
import { linkChatDirectory } from './chatWorkspaceMirror';
import { chatDataRoot, mirrorsRoot } from './chatWorkspaceModel';
import { syncChatWorkspace } from './chatWorkspaceSync';
import { agents, resumeArgs, type Agent } from './localChatModel';
import { directories, discoverChats, importTemplates, indexChats, isLegacyChat, newChat, prepareMirror, saveChat, type Chat } from './localChats';
import { syncConversations } from './syncConversations';

const help = `hh chat                         Choose a local conversation or start one
hh chat --list                  Print local chats as JSON
hh chat --new --agent NAME [--workspace SLUG] [--title TEXT]
hh chat --resume ID [--agent NAME]
hh chat import [templates|conversations]
Agents: ${agents.join(', ')}
Use --offline to skip server sync.`;

async function workspaceApi(offline: boolean, importing = false): Promise<ChatWorkspaceApi> {
  const credentials = offline ? null : await readCredentials().catch(() => null);
  return createChatWorkspaceHttpApi({
    token: () => {
      if (!credentials) throw new Error('No credentials for the active server');
      return credentials.token;
    },
    timeoutMs: importing ? 15_000 : 800,
  });
}

async function installedAgents() {
  const installed = new Map<Agent, string>();
  for (const agent of agents) {
    const binary = await resolveCommandOnPath(agent, process.env.PATH ?? null);
    if (binary) installed.set(agent, path.resolve(binary));
  }
  return installed;
}

function launch(binary: string, args: string[], cwd: string) {
  return new Promise<number>((resolve, reject) => {
    const child = spawn(binary, args, { cwd, stdio: 'inherit' });
    // The foreground child receives terminal interrupts too. Let it handle them.
    const interrupt = () => {};
    process.on('SIGINT', interrupt);
    child.once('error', reject);
    child.once('close', (code, signal) => {
      process.off('SIGINT', interrupt);
      resolve(code ?? (signal === 'SIGINT' ? 130 : 1));
    });
  });
}

async function pick(home: string, installed: Agent[]) {
  if (!process.stdin.isTTY) throw new Error(help);
  const chats = await discoverChats(home);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const choose = async (label: string, options: string[]) => {
    options.forEach((value, i) => console.log(i + 1, value.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')));
    while (true) {
      const answer = (await rl.question(label + ' [1] (q to cancel) ')).trim();
      if (answer === 'q') return null;
      const i = Number(answer || 1) - 1;
      if (Number.isInteger(i) && options[i] !== undefined) return i;
    }
  };
  try {
    const choice = await choose('Chat', ['New chat', ...chats.map(c =>
      `${c.pinned ? '* ' : ''}${c.created.slice(0, 10)}  ${c.title}  [${c.workspace} / ${c.agent ?? '?'}]  ${c.id}`)]);
    if (choice === null) return;
    const chat = chats[choice - 1];
    let workspace = chat?.workspace ?? 'default';
    if (!chat) {
      const names = ['default', ...(await directories(mirrorsRoot(home))).filter(n => n !== 'default' && isChatWorkspaceSlug(n))];
      const index = await choose('Workspace', names);
      if (index === null) return;
      workspace = names[index]!;
    }
    const names = installed.sort((a, b) => Number(b === chat?.agent) - Number(a === chat?.agent));
    const index = await choose('Agent', names);
    if (index === null) return;
    const title = chat ? undefined : await rl.question('Title (optional) ');
    return { chat, workspace, title, agent: names[index]! };
  } finally {
    rl.close();
  }
}

export async function runChat(args: string[], deps = {
  home: os.homedir(), api: workspaceApi, syncConversations, installedAgents, launch, pick, print: console.log,
}): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, offline: { type: 'boolean' },
    list: { type: 'boolean' }, new: { type: 'boolean' }, resume: { type: 'string' },
    workspace: { type: 'string' }, agent: { type: 'string' }, title: { type: 'string' },
  } });
  const { home, print } = deps;
  const offline = !!values.offline;
  if (values.help) { print(help); return 0; }
  if ([values.list, values.new, values.resume !== undefined, positionals.length].filter(Boolean).length > 1) throw new Error(help);
  if (values.list) {
    print(JSON.stringify(await discoverChats(home), null, 2));
    return 0;
  }
  if (positionals.length) {
    const [command, kind] = positionals;
    if (command !== 'import' || positionals.length > 2 || (kind && !['templates', 'conversations'].includes(kind))) throw new Error(help);
    const warn = (message: string, error?: unknown) => {
      console.error(message, error instanceof Error ? error.message : '');
    };
    if (kind !== 'templates') {
      const chats = await indexChats(home);
      print('Indexed ' + chats.length + ' conversations');
      // Web-created chat-* folders already belong to sessions with their own tags.
      const legacy = chats.filter(isLegacyChat);
      if (!offline && legacy.length) {
        try {
          print(JSON.stringify(await deps.syncConversations(home, legacy)));
        } catch (error) {
          warn('Conversation sync stopped. Local index saved. Retry with hh chat import conversations.', error);
        }
      }
    }
    if (kind !== 'conversations') {
      print(JSON.stringify(await importTemplates(home, await deps.api(offline, true), offline ? undefined : warn)));
    }
    return 0;
  }

  const installed = await deps.installedAgents();
  if (!installed.size) throw new Error('No supported agents found on PATH');
  let chat: Chat | undefined;
  let { agent, title, workspace = 'default' } = values;
  if (values.resume !== undefined) {
    chat = (await discoverChats(home)).find(c => c.id === values.resume);
    if (!chat) throw new Error('Unknown chat');
    agent ??= chat.agent;
  } else if (!values.new) {
    const selected = await deps.pick(home, [...installed.keys()]);
    if (!selected) return 0;
    ({ chat, agent, workspace, title } = selected);
  }
  const harness = agents.find(name => name === agent);
  const binary = harness && installed.get(harness);
  if (!harness || !binary) throw new Error('Choose an installed --agent from ' + [...installed.keys()].join(', '));
  chat ??= await newChat(home, workspace, title);
  const slug = chat.workspace;
  const dir = path.join(chatDataRoot(home), chat.directory);
  const mirror = await prepareMirror(home, slug);
  const api = await deps.api(offline);
  const sync = () => syncChatWorkspace({ homeDir: home, api, slug });
  await sync();
  await linkChatDirectory(dir, mirror);
  const resume = chat.started && (!chat.agent || chat.agent === harness);
  await saveChat(home, chat, harness, resume);
  try {
    const code = await deps.launch(binary, resume ? resumeArgs(harness) : [], dir);
    if (code === 0 && !resume) await saveChat(home, chat, harness, true);
    return code;
  } finally {
    await sync().catch(() => {});
  }
}
