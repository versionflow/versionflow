import type {
  AppliedReleaseFiles,
  ReleasePlan,
} from '../../shared/types/release.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import {
  isFileNotFoundError,
  removeFile,
  writeTextFile,
} from '../../effects/fs/index.js';
import { ReleaseRollbackError } from './release-rollback-error.js';
import { removeReleasedChangesets } from './remove-released-changesets.js';
import { updateChangelogs } from './update-changelogs.js';
import { updateFlowStates } from './update-flow-states.js';
import { updatePkgJsonFiles } from './update-pkg-json-files.js';

/**
 * Apply a release plan to disk, rolling every write back on any error and
 * then rejecting with it. If a file could not be rolled back, rejects with a
 * `ReleaseRollbackError` naming every such file instead.
 *
 * @returns The files each stage wrote or removed, as absolute paths
 */
export async function executeReleasePlan(
  packagesState: PackagesState,
  releasePlan: ReleasePlan,
): Promise<AppliedReleaseFiles> {
  // Key is the absolute file path, value is the original file content before modification
  const originalFiles: Record<string, string | undefined> = {};

  try {
    // Execute each update in stages. Modify `originalFiles` in each stage
    // method; the paths a stage adds to it are the files that stage touched.
    const filesTouchedBy = async (stage: () => Promise<void>) => {
      const before = new Set(Object.keys(originalFiles));
      await stage();
      return Object.keys(originalFiles).filter(
        (filePath) => !before.has(filePath),
      );
    };

    const packageJsonFiles = await filesTouchedBy(() =>
      updatePkgJsonFiles(releasePlan, packagesState, originalFiles),
    );

    const flowStateFiles = await filesTouchedBy(() =>
      updateFlowStates(releasePlan, originalFiles),
    );

    const changelogFiles = await filesTouchedBy(() =>
      updateChangelogs(releasePlan, originalFiles),
    );

    const removedChangesetFiles = await filesTouchedBy(() =>
      removeReleasedChangesets(releasePlan, originalFiles),
    );

    return {
      packageJsonFiles,
      flowStateFiles,
      changelogFiles,
      removedChangesetFiles,
    };
  } catch (error) {
    // Rollback any changes made to files
    const unrestoredFilePaths: string[] = [];

    for (const [filePath, originalContent] of Object.entries(originalFiles)) {
      try {
        if (originalContent === undefined) {
          // The file did not exist before this run, so remove what was created.
          await removeFile(filePath);
        } else {
          await writeTextFile(filePath, originalContent);
        }
      } catch (restoreError) {
        if (
          originalContent === undefined &&
          isFileNotFoundError(restoreError)
        ) {
          continue;
        }

        unrestoredFilePaths.push(filePath);
      }
    }

    if (unrestoredFilePaths.length > 0) {
      throw new ReleaseRollbackError(unrestoredFilePaths, error);
    }

    throw error;
  }
}
