import type {
  ChangesetReleasePlan,
  PackageBumps,
  PackageFlowMap,
  ReleasePlan,
} from '../../shared/types/release.js';
import { buildPackageReleases } from './build-package-releases.js';

import { getDependencyUpdates } from './get-dependency-updates.js';
import { getNewVersions } from './get-new-versions.js';
import { getPackageBumps } from './get-package-bumps.js';
import { getReleaseBumpIntents } from './get-release-bump-intents.js';
import { getSameVersionBatches } from './get-same-version-batches.js';
import { getUpdatedFlowStatesForRelease } from './get-updated-flow-states-for-release.js';
import type { FlowState, VersionflowConfig } from '@versionflow/config';
import type { PackagesState } from '../../shared/types/packages-state.js';

type PreparedReleasePlan = {
  releasePlan: ReleasePlan;
  changesetsReleasePlan: ChangesetReleasePlan;
  packageBumps: PackageBumps;
};

export function prepareReleasePlan(
  config: VersionflowConfig,
  flowStates: Record<string, FlowState>,
  packagesState: PackagesState,
  changesetsReleasePlan: ChangesetReleasePlan,
): PreparedReleasePlan {
  // Every package included in a flow that releases from the current branch,
  // keyed to its prerelease tag (if any). Used to filter and correctly
  // version-bump transitive dependents and linked packages.
  const packageFlows = Object.create(null) as PackageFlowMap;
  const releasingFlowNames: string[] = [];

  for (const [flowName, flowReleasePlan] of Object.entries(
    changesetsReleasePlan,
  )) {
    const flowConfig = config.releaseFlows[flowName];

    if (!flowConfig) {
      continue;
    }

    releasingFlowNames.push(flowName);

    for (const packageName of flowConfig.include) {
      packageFlows[packageName] = {
        prereleaseTag: flowReleasePlan.prereleaseTag,
      };
    }
  }

  const sameVersionBatches = getSameVersionBatches(releasingFlowNames, config);

  const finalBumpIntents = getReleaseBumpIntents(
    changesetsReleasePlan,
    packagesState,
    packageFlows,
    sameVersionBatches,
  );

  const newVersions = getNewVersions(
    finalBumpIntents,
    packagesState,
    packageFlows,
  );

  const { versionSpecifiersToUpdate, dependencyUpdateMessages } =
    getDependencyUpdates(newVersions, packagesState, packageFlows);

  const packagesToRelease = buildPackageReleases(
    finalBumpIntents,
    newVersions,
    packagesState,
    dependencyUpdateMessages,
  );

  // Only remove changesets that are part of stable releases. Prerelease changesets need to be kept until the stable release goes out, at which point they will be removed
  const changesetPathsToRemove = Object.values(changesetsReleasePlan).flatMap(
    (flowReleasePlan) =>
      flowReleasePlan.prereleaseTag
        ? []
        : flowReleasePlan.changesets.map((c) => c.absoluteFilePath),
  );

  const packageBumps = getPackageBumps(
    changesetsReleasePlan,
    finalBumpIntents,
    dependencyUpdateMessages,
    sameVersionBatches,
  );

  const updatedFlowStates = getUpdatedFlowStatesForRelease(
    changesetsReleasePlan,
    flowStates,
    config.releaseFlows,
  );

  return {
    releasePlan: {
      packagesToRelease,
      versionSpecifiersToUpdate,
      changesetPathsToRemove,
      updatedFlowStates,
    },
    changesetsReleasePlan,
    packageBumps,
  };
}
