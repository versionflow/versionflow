import type {
  AppliedReleaseFiles,
  ChangesetReleasePlan,
  PackageBumps,
  ReleasePlan,
} from '../../shared/types/release.js';

import type { VersionReport } from './version-report.js';
import type { VersionflowConfig } from '@versionflow/config';
import { buildStatusReport } from './build-status-report.js';
import { compareCodePoints } from '../ordering/index.js';
import { toReportFilePath } from './to-report-file-path.js';

/**
 * Map an applied release plan to the `version --json` document: the
 * `status --json` document for the same plan, plus the files that were
 * touched. Pure: everything it reports comes from its arguments.
 *
 * @param input.appliedFiles What `executeReleasePlan` touched; `undefined`
 *   when nothing was released and so nothing was written
 * @param input.workspaceRoot File paths are reported relative to it
 */
export function buildVersionReport(input: {
  branch: string;
  flows: string[];
  config: VersionflowConfig;
  releasePlan: ReleasePlan;
  changesetsReleasePlan: ChangesetReleasePlan;
  packageBumps: PackageBumps;
  appliedFiles: AppliedReleaseFiles | undefined;
  workspaceRoot: string;
}): VersionReport {
  const { appliedFiles, ...statusInput } = input;

  const toReportFiles = (absoluteFilePaths: string[] | undefined) =>
    (absoluteFilePaths ?? [])
      .map((filePath) => toReportFilePath(input.workspaceRoot, filePath))
      .sort(compareCodePoints);

  return {
    ...buildStatusReport(statusInput),
    packageJsonFiles: toReportFiles(appliedFiles?.packageJsonFiles),
    changelogFiles: toReportFiles(appliedFiles?.changelogFiles),
    flowStateFiles: toReportFiles(appliedFiles?.flowStateFiles),
    removedChangesetFiles: toReportFiles(appliedFiles?.removedChangesetFiles),
  };
}
