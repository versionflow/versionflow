import type {
  BumpIntents,
  PackageFlowMap,
} from '../../shared/types/release.js';

import type { PackagesState } from '../../shared/types/packages-state.js';
import { getUpdatedVersion } from '../versions/index.js';

/**
 * The new version of every package that has a bump intent, by package name:
 * computed from its current version, its bump type and its flow's prerelease
 * tag. Throws when a package with an intent is not in `packagesState`.
 */
export function getNewVersions(
  intents: BumpIntents,
  packagesState: PackagesState,
  packageFlows: PackageFlowMap,
): Record<string, string> {
  const newVersions = Object.create(null) as Record<string, string>;

  for (const [packageName, intent] of Object.entries(intents)) {
    const packageDetails = packagesState[packageName];

    if (!packageDetails) {
      throw new Error(
        `Package ${packageName} scheduled for release does not exist in the packages state. This is likely a bug in VersionFlow. Please report it to the maintainers.`,
      );
    }

    newVersions[packageName] = getUpdatedVersion(
      packageDetails.packageJson.version,
      intent.bumpType,
      packageFlows[packageName]?.prereleaseTag,
    );
  }

  return newVersions;
}
