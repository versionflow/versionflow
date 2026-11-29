import type {
  BumpIntents,
  PackageFlowMap,
} from '../../shared/types/release.js';

import type { PackagesState } from '../../shared/types/packages-state.js';
import { evaluateDependencyEdge } from './evaluate-dependency-edge.js';
import { getUpdatedVersion } from '../versions/index.js';

/**
 * Adds a `patch` bump intent for every package that has no intent yet, is in
 * `packageFlows`, and depends on a package with an intent through an edge that
 * the dependency's new version forces a release for (see
 * `evaluateDependencyEdge`). A package added this way counts as a dependency
 * in turn, so chains are followed to the end.
 *
 * Mutates `intents` in place. Returns whether any intent was added.
 */
export function addDependentBumpIntents(
  intents: BumpIntents,
  packagesState: PackagesState,
  packageFlows: PackageFlowMap,
): boolean {
  let changed = false;

  // BFS over the packages currently holding an intent, growing as dependents
  // are discovered so transitive chains are handled without recursion. A name
  // is only ever pushed when its intent is newly created (below), so nothing
  // can be enqueued twice — no visited-set guard is needed.
  const queue = Object.keys(intents);

  while (queue.length > 0) {
    const packageName = queue.shift();

    if (packageName === undefined) {
      continue;
    }

    const intent = intents[packageName];
    const packageDetails = packagesState[packageName];

    if (!intent || !packageDetails) {
      continue;
    }

    const newVersion = getUpdatedVersion(
      packageDetails.packageJson.version,
      intent.bumpType,
      packageFlows[packageName]?.prereleaseTag,
    );

    for (const dependentName of packageDetails.dependents ?? []) {
      // Only bump dependents that belong to a flow being released from the
      // current branch. Packages outside those flows must not be bumped.
      const dependentFlow = packageFlows[dependentName];

      if (!dependentFlow) {
        continue;
      }

      // A dependency may be listed in several fields; any non-dev edge that
      // forces a release is enough.
      const edges =
        packagesState[dependentName]?.dependencies[packageName] ?? [];

      const forcesDependentRelease = edges.some(
        (edge) =>
          evaluateDependencyEdge(edge, newVersion).forcesDependentRelease,
      );

      if (!forcesDependentRelease || intents[dependentName]) {
        continue;
      }

      intents[dependentName] = {
        bumpType: 'patch',
        messagesPerCategory: {},
      };
      changed = true;
      queue.push(dependentName);
    }
  }

  return changed;
}
