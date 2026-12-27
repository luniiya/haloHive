import { trimIdent } from '../strings/trimIdent.js';
import { isSessionHaloHiveToolsEnabled } from '../mcpServers/sessionSelectionV1.js';
import {
  isCodingPromptResponseOptionsEnabled,
  resolveCodingPromptSessionTitleInstructionModeV1,
} from './codingPromptBehaviorV1.js';

export const HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_INITIAL_V1 = trimIdent(`
  # Session title

  Name the session with the change_title tool as soon as you know what it is about: the first user message that asks for something (a task, a question, a problem) gets a short, specific title for that, set before you answer it. If a message is only a greeting or small talk, do not set a title yet ("Greeting", "Hello", "Chat" name nothing); wait for the first message with real content.

  This title-change tool call is always allowed and does not require asking the user for permission.

  The tool may be exposed under different names depending on the provider. Prefer "mcp__halohive__change_title" when available; otherwise use an equivalent alias (for example: change_title).
`);

export const HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_ONGOING_V1 = trimIdent(`
  ${HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_INITIAL_V1}

  Call the title tool again if the task changes significantly.
`);

export const HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_V1 = HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_ONGOING_V1;

export const HALOHIVE_BASE_SYSTEM_PROMPT_OPTIONS_V1 = trimIdent(`
  # Options

  You have a way to give a user a easy way to answer your questions if you know possible answers. To provide this, you need to output in your final response an XML:

  <options>
      <option>Option 1</option>
      ...
      <option>Option N</option>
  </options>

  You must output this in the very end of your response, not inside of any other text. Do not wrap it into a codeblock. Always dedicate "<options>" and "</options>" to a dedicated line. Never output anything like "custom", user always have an option to send a custom message. Do not enumerate options in both text and options block.
  Always prefer to use the options mode to the text mode. Try to keep options minimal, better to clarify in a next steps.

  # Plan mode with options

  When you are in the plan mode, you must use the options mode to give the user a easy way to answer your questions if you know possible answers. Do not assume what is needed, when there is discrepancy between what you need and what you have, you must use the options mode.
`);

export const HALOHIVE_BASE_SYSTEM_PROMPT_ATTACHMENTS_V1 = trimIdent(`
  # Attachments

  A user message may include an attachments block:

  [attachments]
  - <path> (...)
  [/attachments]

  When present, open and analyze the referenced file paths before answering. Relative paths are relative to the session working directory, not your home directory. If a file cannot be opened, explain the error and ask the user how to proceed.
`);

export const HALOHIVE_BASE_SYSTEM_PROMPT_LINKED_WORKSPACE_FILES_V1 = trimIdent(`
  # Linked workspace files

  A user may also reference project/workspace files inline using \`@path\` (for example: \`@src/app.ts\` or \`@README.md\`).

  Treat these \`@path\` references as file paths relative to the session/worktree. When you see them, open and analyze the referenced files before answering.
`);

export function buildHaloHiveBaseSystemPromptV1(args?: Readonly<{
  settings?: Record<string, unknown> | null | undefined;
  sessionTitleToolAvailable?: boolean;
  sessionMetadata?: unknown;
}>): string {
  const blocks: string[] = [];
  const sessionTitleUpdatesMode = resolveCodingPromptSessionTitleInstructionModeV1(args?.settings, args?.sessionMetadata);
  const titleToolAvailable = args?.sessionTitleToolAvailable !== false && isSessionHaloHiveToolsEnabled(args?.sessionMetadata);
  if (titleToolAvailable && sessionTitleUpdatesMode === 'initial') {
    blocks.push(HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_INITIAL_V1);
  } else if (titleToolAvailable && sessionTitleUpdatesMode === 'ongoing') {
    blocks.push(HALOHIVE_BASE_SYSTEM_PROMPT_SESSION_TITLE_ONGOING_V1);
  }
  if (isCodingPromptResponseOptionsEnabled(args?.settings)) {
    blocks.push(HALOHIVE_BASE_SYSTEM_PROMPT_OPTIONS_V1);
  }
  blocks.push(
    HALOHIVE_BASE_SYSTEM_PROMPT_ATTACHMENTS_V1,
    HALOHIVE_BASE_SYSTEM_PROMPT_LINKED_WORKSPACE_FILES_V1,
  );
  return blocks.join('\n\n').trim();
}

export const HALOHIVE_BASE_SYSTEM_PROMPT_V1 = buildHaloHiveBaseSystemPromptV1();
