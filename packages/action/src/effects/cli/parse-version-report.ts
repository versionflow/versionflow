import { z } from 'zod';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { VersionReport } from '../../shared/types/version-report.js';

const versionReportSchema = z.object({
  hasReleases: z.boolean(),
  flows: z.array(
    z.object({
      name: z.string(),
      pendingChangesets: z.array(
        z.object({
          file: z.string(),
          packages: z.array(z.string()),
          changelogCategoryLabel: z.exactOptional(z.string()),
          excludeFromChangelog: z.boolean(),
          message: z.string(),
        }),
      ),
      packagesToRelease: z.array(
        z.object({
          name: z.string(),
          currentVersion: z.string(),
          newVersion: z.string(),
        }),
      ),
    }),
  ),
  packageJsonFiles: z.array(z.string()),
  changelogFiles: z.array(z.string()),
  flowStateFiles: z.array(z.string()),
  removedChangesetFiles: z.array(z.string()),
});

/** Reads a `version --json` document, ignoring keys it does not use. */
export function parseVersionReport(value: unknown): ParseResult<VersionReport> {
  const result = versionReportSchema.safeParse(value);
  return result.success
    ? { ok: true, value: result.data }
    : {
        ok: false,
        problems: result.error.issues.map(
          (issue) => `${issue.path.join('.')}: ${issue.message}`,
        ),
      };
}
