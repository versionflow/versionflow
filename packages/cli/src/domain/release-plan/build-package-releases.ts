import type {
  BumpIntents,
  PackageReleaseInfo,
} from '../../shared/types/release.js';

import type { PackagesState } from '../../shared/types/packages-state.js';
import path from 'node:path';

const DEPENDENCY_UPDATE_CATEGORY = 'Dependency updates';

export function buildPackageReleases(
  intents: BumpIntents,
  newVersions: Record<string, string>,
  packagesState: PackagesState,
  dependencyUpdateMessages: Record<string, string[]>,
): Record<string, PackageReleaseInfo> {
  const packagesToRelease = Object.create(null) as Record<
    string,
    PackageReleaseInfo
  >;

  for (const [packageName, intent] of Object.entries(intents)) {
    const packageDetails = packagesState[packageName];
    const newVersion = newVersions[packageName];

    // This condition should never happen
    if (!packageDetails || newVersion === undefined) {
      continue;
    }

    const releaseMessagesPerCategory: Record<string, string[]> = {
      ...intent.messagesPerCategory,
    };

    const dependencyMessages = dependencyUpdateMessages[packageName];

    if (dependencyMessages && dependencyMessages.length > 0) {
      releaseMessagesPerCategory[DEPENDENCY_UPDATE_CATEGORY] =
        dependencyMessages;
    }

    packagesToRelease[packageName] = {
      oldVersion: packageDetails.packageJson.version,
      newVersion,
      pkgJsonAbsolutePath: path.join(
        packageDetails.absoluteDirPath,
        'package.json',
      ),
      changelogAbsolutePath: path.join(
        packageDetails.absoluteDirPath,
        'CHANGELOG.md',
      ),
      releaseMessagesPerCategory,
    };
  }

  return packagesToRelease;
}
