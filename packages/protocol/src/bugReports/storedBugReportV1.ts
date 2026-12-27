import { z } from 'zod';

import { lazySchema } from '../lazySchema.js';

/**
 * Bug reports agents file from inside haloHive. Each one is a single account KV entry, so the
 * server needs no table of its own; the CLI reads and writes them through `/v1/kv`.
 */
export const BUG_REPORT_KV_PREFIX = '@halohive/bug-report/v1/';

export const BUG_REPORT_STATUSES = ['open', 'in_progress', 'fixed', 'wont_fix', 'duplicate'] as const;
export const BUG_REPORT_SEVERITIES = ['low', 'normal', 'high', 'critical'] as const;

export const BUG_REPORT_LIMITS = {
  title: 200,
  description: 20_000,
  logs: 50_000,
  note: 4_000,
  notes: 50,
} as const;

export const BugReportStatusSchema = lazySchema(() => z.enum(BUG_REPORT_STATUSES));
export type BugReportStatus = z.infer<typeof BugReportStatusSchema>;
export const BugReportSeverityLevelSchema = lazySchema(() => z.enum(BUG_REPORT_SEVERITIES));
export type BugReportSeverityLevel = z.infer<typeof BugReportSeverityLevelSchema>;

const optionalId = () => z.string().trim().min(1).max(256).optional();

export const BugReportNoteV1Schema = lazySchema(() => z.object({
  at: z.number().int().nonnegative(),
  text: z.string().max(BUG_REPORT_LIMITS.note),
  status: BugReportStatusSchema.optional(),
  sessionId: optionalId(),
}));
export type BugReportNoteV1 = z.infer<typeof BugReportNoteV1Schema>;

export const StoredBugReportV1Schema = lazySchema(() => z.object({
  v: z.literal(1),
  id: z.string().min(1),
  title: z.string().min(1).max(BUG_REPORT_LIMITS.title),
  description: z.string().max(BUG_REPORT_LIMITS.description),
  status: BugReportStatusSchema,
  severity: BugReportSeverityLevelSchema,
  sessionId: optionalId(),
  machineId: optionalId(),
  provider: z.string().trim().min(1).max(128).optional(),
  logs: z.string().max(BUG_REPORT_LIMITS.logs).optional(),
  duplicateOf: optionalId(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  notes: z.array(BugReportNoteV1Schema).max(BUG_REPORT_LIMITS.notes),
}));
export type StoredBugReportV1 = z.infer<typeof StoredBugReportV1Schema>;

/** What `bug.list` returns per report: everything except the long fields. */
export type BugReportSummaryV1 = Omit<StoredBugReportV1, 'description' | 'logs' | 'notes'> & Readonly<{
  noteCount: number;
}>;

export const BugReportCreateInputSchema = lazySchema(() => z.object({
  title: z.string().trim().min(1).max(BUG_REPORT_LIMITS.title),
  description: z.string().trim().min(1).max(BUG_REPORT_LIMITS.description),
  severity: BugReportSeverityLevelSchema.optional(),
  sessionId: optionalId(),
  machineId: optionalId(),
  provider: z.string().trim().min(1).max(128).optional(),
  // Longer excerpts are trimmed, not rejected: a log tail is still useful cut short.
  logs: z.string().optional(),
}));
export type BugReportCreateInput = z.infer<typeof BugReportCreateInputSchema>;

export const BugReportListInputSchema = lazySchema(() => z.object({
  status: z.union([BugReportStatusSchema, z.literal('all')]).optional(),
  query: z.string().trim().max(200).optional(),
  limit: z.number().int().min(1).max(200).optional(),
}));
export type BugReportListInput = z.infer<typeof BugReportListInputSchema>;

export const BugReportGetInputSchema = lazySchema(() => z.object({
  id: z.string().trim().min(1).max(128),
}));
export type BugReportGetInput = z.infer<typeof BugReportGetInputSchema>;

export const BugReportUpdateInputSchema = lazySchema(() => z.object({
  id: z.string().trim().min(1).max(128),
  status: BugReportStatusSchema.optional(),
  note: z.string().trim().min(1).max(BUG_REPORT_LIMITS.note).optional(),
  duplicateOf: z.string().trim().min(1).max(128).optional(),
  sessionId: optionalId(),
}).refine((input) => input.status !== undefined || input.note !== undefined, {
  message: 'status or note is required',
}));
export type BugReportUpdateInput = z.infer<typeof BugReportUpdateInputSchema>;

export function bugReportKvKey(id: string): string {
  return `${BUG_REPORT_KV_PREFIX}${id}`;
}

/** Time-ordered, so KV listing by key is oldest first. */
export function newBugReportId(now: number, random: () => number = Math.random): string {
  const suffix = Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0');
  return `${now.toString(36)}-${suffix}`;
}

export function summarizeBugReport(report: StoredBugReportV1): BugReportSummaryV1 {
  const { description: _d, logs: _l, notes, ...rest } = report;
  return { ...rest, noteCount: notes.length };
}
