import type { StatusReportChangeset } from './status-report.js';
import type { UnsavedChangeset } from '../../shared/types/changeset.js';

/**
 * One changeset as every JSON report shows it: `status --json`,
 * `version --json` and `changeset --json` alike.
 *
 * @param file The changeset's path, already relative to the workspace root
 */
export function buildReportChangeset(
  changeset: UnsavedChangeset,
  file: string,
): StatusReportChangeset {
  return {
    file,
    packages: changeset.packages,
    ...(changeset.bumpType === undefined
      ? {}
      : { bumpType: changeset.bumpType }),
    ...(changeset.changelogCategoryLabel === undefined
      ? {}
      : { changelogCategoryLabel: changeset.changelogCategoryLabel }),
    excludeFromChangelog: changeset.excludeFromChangelog === true,
    message: changeset.message.trim(),
  };
}
