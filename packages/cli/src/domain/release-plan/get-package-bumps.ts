import type {
  BumpIntents,
  ChangesetReleasePlan,
  PackageBumps,
  ReleaseReason,
} from '../../shared/types/release.js';

import type { SameVersionBatch } from './same-version-batch.js';
import { getDirectBumpIntents } from './get-direct-bump-intents.js';

/**
 * Explain each released package once bump propagation has settled: its final
 * bump type and every reason that holds for it, not just the one that created
 * its intent first.
 *
 * - `changeset` — a pending, non-excluded changeset names the package.
 * - `dependency` — a released dependency forces a release of the package
 *   (`dependencyUpdateMessages` records exactly those edges).
 * - `sameVersion` — the package's batch added it, or raised its bump type
 *   above what its other reasons give.
 */
export function getPackageBumps(
  changesetsReleasePlan: ChangesetReleasePlan,
  finalBumpIntents: BumpIntents,
  dependencyUpdateMessages: Record<string, string[]>,
  sameVersionBatches: SameVersionBatch[],
): PackageBumps {
  const directBumpIntents = getDirectBumpIntents(changesetsReleasePlan);
  const packageBumps = Object.create(null) as PackageBumps;

  for (const [packageName, finalIntent] of Object.entries(finalBumpIntents)) {
    const reasons: ReleaseReason[] = [];
    const directBumpType = directBumpIntents[packageName]?.bumpType;
    const hasDependencyReason =
      (dependencyUpdateMessages[packageName]?.length ?? 0) > 0;

    if (directBumpType) {
      reasons.push('changeset');
    }

    if (hasDependencyReason) {
      reasons.push('dependency');
    }

    // A dependency only ever forces a patch, and a direct bump is never lower
    // than one, so this is the bump the other reasons give on their own.
    const baseBumpType =
      directBumpType ?? (hasDependencyReason ? 'patch' : undefined);

    const isBatchMember = sameVersionBatches.some((batch) =>
      batch.packages.includes(packageName),
    );

    if (
      isBatchMember &&
      (baseBumpType === undefined || finalIntent.bumpType !== baseBumpType)
    ) {
      reasons.push('sameVersion');
    }

    packageBumps[packageName] = { bumpType: finalIntent.bumpType, reasons };
  }

  return packageBumps;
}
