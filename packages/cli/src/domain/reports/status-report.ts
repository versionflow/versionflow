import type { ReleaseReason } from '../../shared/types/release.js';
import type { VersionBumpType } from '@versionflow/config';

/**
 * The `status --json` document. A public contract: additions are
 * non-breaking, renames and removals are breaking.
 */
export type StatusReport = {
  hasReleases: boolean;
  branch: string;
  flows: StatusReportFlow[];
};

export type StatusReportFlow = {
  name: string;
  type: 'stable' | 'prerelease';
  /** `null` on a stable flow and on a prerelease flow's stable branch. */
  stage: string | null;
  /** `null` whenever `stage` is `null`. */
  prereleaseTag: string | null;
  pendingChangesets: StatusReportChangeset[];
  packagesToRelease: StatusReportPackage[];
};

export type StatusReportChangeset = {
  /** Relative to the workspace root, `/`-separated. */
  file: string;
  packages: string[];
  /** Omitted for a changeset excluded from the changelog. */
  bumpType?: VersionBumpType;
  /** Omitted for a changeset excluded from the changelog. */
  changelogCategoryLabel?: string;
  excludeFromChangelog: boolean;
  message: string;
};

export type StatusReportPackage = {
  name: string;
  currentVersion: string;
  newVersion: string;
  bumpType: VersionBumpType;
  reasons: ReleaseReason[];
  /** Pending, non-excluded changesets in this flow naming the package. */
  changesetFiles: string[];
};
