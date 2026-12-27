import type { SessionRuntimeIssueV1 } from '@halohive/protocol';

/** One log line per failed turn, so a failure is never silent in the CLI log. */
export function runtimeIssueLogLine(issue: SessionRuntimeIssueV1): string {
  const fields = [
    `provider=${issue.provider ?? 'agent'}`,
    `code=${issue.code}`,
    `source=${issue.source}`,
    issue.providerTurnId ? `turn=${issue.providerTurnId}` : null,
    issue.sanitizedPreview ? `message=${JSON.stringify(issue.sanitizedPreview)}` : null,
  ];
  return `[runtime-issue] turn failed: ${fields.filter(Boolean).join(' ')}`;
}
