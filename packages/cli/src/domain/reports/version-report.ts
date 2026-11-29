import type { StatusReport } from './status-report.js';

/**
 * The `version --json` document: the `status --json` document for the plan
 * that was applied, plus the files applying it touched. A public contract:
 * additions are non-breaking, renames and removals are breaking.
 *
 * Every file list is relative to the workspace root, `/`-separated, sorted,
 * and empty when nothing was released.
 */
export type VersionReport = StatusReport & {
  /** `package.json` files written: new versions and dependency range rewrites. */
  packageJsonFiles: string[];
  /** `CHANGELOG.md` files written or created. */
  changelogFiles: string[];
  /** Flow-state files written or created. */
  flowStateFiles: string[];
  /** Changeset files deleted. Stable releases only. */
  removedChangesetFiles: string[];
};
