import type {
  PackageFlowMap,
  VersionSpecifiersUpdateInfo,
} from '../../shared/types/release.js';

import type { PackagesState } from '../../shared/types/packages-state.js';
import { evaluateDependencyEdge } from './evaluate-dependency-edge.js';

/**
 * Derive version specifiers to update in dependent packages
 * and messages to include in their changelogs based on the new versions of their dependencies.
 */
export function getDependencyUpdates(
  newVersions: Record<string, string>,
  packagesState: PackagesState,
  packageFlows: PackageFlowMap,
): {
  versionSpecifiersToUpdate: Record<string, VersionSpecifiersUpdateInfo[]>;
  dependencyUpdateMessages: Record<string, string[]>;
} {
  const versionSpecifiersToUpdate = Object.create(null) as Record<
    string,
    VersionSpecifiersUpdateInfo[]
  >;
  const dependencyUpdateMessages = Object.create(null) as Record<
    string,
    string[]
  >;

  for (const [dependencyName, newVersion] of Object.entries(newVersions)) {
    const dependents = packagesState[dependencyName]?.dependents ?? [];

    for (const dependentName of dependents) {
      // Packages outside the flows being released are left untouched
      if (!packageFlows[dependentName]) {
        continue;
      }

      // One edge per field listing the dependency (e.g. peer + dev). Every
      // broken edge gets its own rewrite; the changelog message is per
      // dependency, not per field.
      const edges =
        packagesState[dependentName]?.dependencies[dependencyName] ?? [];
      let forcesDependentRelease = false;

      for (const edge of edges) {
        const evaluation = evaluateDependencyEdge(edge, newVersion);

        if (
          evaluation.rangeIsBroken &&
          evaluation.newVersionSpecifier !== undefined
        ) {
          const specifierUpdates =
            versionSpecifiersToUpdate[dependentName] ?? [];
          specifierUpdates.push({
            oldVersionSpecifier: edge.versionSpecifier,
            newVersionSpecifier: evaluation.newVersionSpecifier,
            dependencyType: edge.type,
            dependencyName,
          });
          versionSpecifiersToUpdate[dependentName] = specifierUpdates;
        }

        forcesDependentRelease ||= evaluation.forcesDependentRelease;
      }

      if (forcesDependentRelease && newVersions[dependentName] !== undefined) {
        const messages = dependencyUpdateMessages[dependentName] ?? [];
        messages.push(`${dependencyName}@${newVersion}`);
        dependencyUpdateMessages[dependentName] = messages;
      }
    }
  }

  return { versionSpecifiersToUpdate, dependencyUpdateMessages };
}
