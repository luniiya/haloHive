import { redactBugReportSensitiveText, trimBugReportTextToMaxBytes } from '@halohive/protocol';

export function redactMcpServerProbeError(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : String(raw ?? '');
  return trimBugReportTextToMaxBytes(redactBugReportSensitiveText(text), 512).trim() || 'unknown error';
}
