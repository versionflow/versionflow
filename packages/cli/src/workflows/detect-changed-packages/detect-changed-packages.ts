import type { VersionflowConfig } from '@versionflow/config';
import type { PackagesState } from '../../shared/types/packages-state.js';

import type { ChangedPackages } from '../../shared/types/changed-packages.js';
import { getChangedPackages } from './get-changed-packages.js';
import { readCurrentBranch } from '../../effects/git/index.js';

/**
 * The packages changed on the current branch and in the working tree.
 * Resolves `undefined` when there is no repository and on any failure (a
 * missing git binary, a corrupt repository, a timeout, a `readPackages`
 * rejection). Never rejects.
 */
export async function detectChangedPackages(
  config: VersionflowConfig,
  readPackages: () => Promise<PackagesState>,
): Promise<ChangedPackages | undefined> {
  try {
    // `currentBranch` may be undefined — an unborn HEAD (a brand-new repo,
    // right after `init`) or a detached checkout. Neither stops detection:
    // the working tree is still readable, and on an unborn HEAD no candidate
    // ref can resolve anyway, so the comparison degrades to uncommitted-only.
    const current = await readCurrentBranch();
    const currentBranch = 'branch' in current ? current.branch : undefined;

    return await getChangedPackages({ config, currentBranch, readPackages });
  } catch {
    return undefined;
  }
}
