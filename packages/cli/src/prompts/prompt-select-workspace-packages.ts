import type { ChangedPackages } from '../shared/types/changed-packages.js';
import type { VersionflowConfig } from '@versionflow/config';
import { buildPackageGroups } from './build-package-groups.js';
import { promptSelectPackages } from './prompt-select-packages.js';

/**
 * Asks for packages, grouped by release flow, with the ones this branch
 * changed in a group of their own. Packages `isSelectable` rejects are not
 * offered.
 */
export async function promptSelectWorkspacePackages({
  message,
  config,
  changedPackages,
  isSelectable,
}: {
  message: string;
  config: VersionflowConfig;
  changedPackages: ChangedPackages | undefined;
  isSelectable?: (packageName: string) => boolean;
}): Promise<string[]> {
  return promptSelectPackages({
    message,
    groups: buildPackageGroups({
      config,
      changedPackages: changedPackages?.packageNames ?? new Set(),
      baseRef: changedPackages?.baseRef,
      isSelectable,
    }),
    validate: (selections) => {
      if (Object.values(selections).flat().length === 0) {
        return 'At least 1 package needs to be selected';
      }

      return true;
    },
  });
}
