import type {
  BumpIntents,
  ChangesetReleasePlan,
  PackageFlowMap,
} from '../../shared/types/release.js';

import type { PackagesState } from '../../shared/types/packages-state.js';
import type { SameVersionBatch } from './same-version-batch.js';
import { addDependentBumpIntents } from './add-dependent-bump-intents.js';
import { getDirectBumpIntents } from './get-direct-bump-intents.js';
import { syncSameVersionBatches } from './sync-same-version-batches.js';

/**
 * The bump intents a release applies: those the changesets ask for directly,
 * plus those that follow from `sameVersionBatches` and from dependents whose
 * range a new version leaves, added in rounds until a round changes nothing.
 *
 * Throws when the intents have not settled after 3 × the package count + 2
 * rounds.
 */
export function getReleaseBumpIntents(
  changesetsReleasePlan: ChangesetReleasePlan,
  packagesState: PackagesState,
  packageFlows: PackageFlowMap,
  sameVersionBatches: SameVersionBatch[],
): BumpIntents {
  const intents = getDirectBumpIntents(changesetsReleasePlan);
  const maxPropagationRounds = 3 * Object.keys(packagesState).length + 2;

  for (let round = 0; round < maxPropagationRounds; round++) {
    // Sync runs before add-dependent in every round: a package may be bumped
    // because it is a member of a same-version batch, and that bump may push a
    // dependent out of its range.
    const synced = syncSameVersionBatches(intents, sameVersionBatches);
    const dependentsAdded = addDependentBumpIntents(
      intents,
      packagesState,
      packageFlows,
    );

    if (!synced && !dependentsAdded) {
      return intents;
    }
  }

  throw new Error(
    `Version bump propagation did not settle within ${String(maxPropagationRounds)} rounds (3x the package count + 2). This is likely a bug in VersionFlow. Please report it to the maintainers.`,
  );
}
