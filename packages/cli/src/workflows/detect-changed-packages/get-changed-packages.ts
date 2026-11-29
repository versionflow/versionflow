import type { VersionflowConfig } from '@versionflow/config';
import type { ChangedPackages } from '../../shared/types/changed-packages.js';
import type { PackagesState } from '../../shared/types/packages-state.js';

import {
  getCommittedChangedFiles,
  getGitRoot,
  getWorkingTreeChangedFiles,
} from '../../effects/git/index.js';
import { mapChangedFilesToPackages } from '../../domain/changed-packages/index.js';
import { resolveBaseRef } from './resolve-base-ref.js';

/**
 * Packages this branch touched. `undefined` means there is no repository to
 * inspect, as opposed to a successful run that found nothing. Rejects if
 * `readPackages` rejects.
 */
export async function getChangedPackages({
  config,
  currentBranch,
  readPackages,
}: {
  config: VersionflowConfig;
  currentBranch: string | undefined;
  readPackages: () => Promise<PackagesState>;
}): Promise<ChangedPackages | undefined> {
  // None of these depend on each other, and the two file listings dominate the
  // cost, so they overlap rather than queue.
  const [repoRoot, resolvedBaseRef, workingTreeFiles] = await Promise.all([
    getGitRoot(),
    resolveBaseRef({ config, currentBranch }),
    getWorkingTreeChangedFiles(),
  ]);

  if (repoRoot === undefined) {
    return undefined;
  }

  const committedFiles =
    resolvedBaseRef === undefined
      ? []
      : await getCommittedChangedFiles(resolvedBaseRef);

  // A base that resolved but could not be diffed is reported as no base.
  const baseRef = committedFiles === undefined ? undefined : resolvedBaseRef;

  const packagesInFlows = new Set(
    Object.values(config.releaseFlows).flatMap(
      (flowConfig) => flowConfig.include,
    ),
  );

  return {
    packageNames: mapChangedFilesToPackages({
      changedFiles: [...(committedFiles ?? []), ...workingTreeFiles],
      repoRoot,
      packagesState: await readPackages(),
      packagesInFlows,
    }),
    baseRef,
  };
}
