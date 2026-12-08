import { z } from 'zod';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { PublishReport } from '../../shared/types/publish-report.js';

const publishReportSchema = z.object({
  success: z.boolean(),
  packages: z.array(
    z.object({
      name: z.string(),
      flow: z.string(),
      version: z.string(),
      tag: z.exactOptional(z.string()),
      outcome: z.enum([
        'published',
        'failed',
        'skipped',
        'pending',
        'alreadyPublished',
      ]),
    }),
  ),
  gitTags: z
    .array(
      z.object({
        name: z.string(),
        commit: z.string(),
        outcome: z.enum([
          'created',
          'pending',
          'alreadyExists',
          'conflict',
          'failed',
        ]),
      }),
    )
    .default([]),
});

/**
 * Reads a `publish --report-file` document, ignoring keys it does not use. A
 * report without `gitTags` has none.
 */
export function parsePublishReport(value: unknown): ParseResult<PublishReport> {
  const result = publishReportSchema.safeParse(value);
  return result.success
    ? { ok: true, value: result.data }
    : {
        ok: false,
        problems: result.error.issues.map(
          (issue) => `${issue.path.join('.')}: ${issue.message}`,
        ),
      };
}
