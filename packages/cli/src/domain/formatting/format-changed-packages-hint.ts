import type { ChangedPackages } from '../../shared/types/changed-packages.js';
import { hint } from './hint.js';

/**
 * The line printed above the package prompt when the changed-package
 * suggestions are incomplete, or `undefined` when they are not.
 */
export function formatChangedPackagesHint(
  changedPackages: ChangedPackages | undefined,
): string | undefined {
  if (changedPackages === undefined) {
    return hint(
      'Could not work out which packages this branch changed, so every package is listed.',
    );
  }

  if (changedPackages.baseRef === undefined) {
    return hint(
      'Could not work out a base branch to compare against, so only uncommitted changes are listed.',
    );
  }

  return undefined;
}
