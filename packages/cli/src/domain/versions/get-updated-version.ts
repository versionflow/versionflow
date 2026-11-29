import { inc, parse } from 'semver';

import type { VersionBumpType } from '@versionflow/config';

export function getUpdatedVersion(
  oldVersion: string,
  bumpType: VersionBumpType,
  prereleaseTag?: string,
): string {
  const parsedVersion = getStableCoreVersion(oldVersion);
  const lastPrereleasePart = parsedVersion.prerelease.at(-1);
  const currentPrereleaseTag =
    typeof parsedVersion.prerelease[0] === 'string'
      ? parsedVersion.prerelease[0]
      : undefined;
  const currentPrereleaseNumber =
    typeof lastPrereleasePart === 'number' ? lastPrereleasePart : 0;

  if (!prereleaseTag) {
    if (currentPrereleaseTag) {
      // When promoting from a prerelease to a stable version, just strip the prerelease suffix (e.g. 1.0.0-next.5 -> 1.0.0)
      return getCoreVersionString(oldVersion);
    }

    // Regular stable version bump, just increment the version as normal (e.g. 1.2.3 -> 1.2.4 for a patch bump)
    return incrementVersion(oldVersion, bumpType);
  }

  // Start a new prerelease cycle (e.g. 1.2.3 -> 1.3.0-next.0 for a minor  or patch bump, or 1.2.3 -> 2.0.0-next.0 for a major bump)
  if (!currentPrereleaseTag) {
    const prereleaseCoreVersion = incrementVersion(
      oldVersion,
      bumpType === 'major' ? 'major' : 'minor',
    );

    return `${prereleaseCoreVersion}-${prereleaseTag}.0`;
  }

  const nextCoreVersion = getNextPrereleaseCoreVersion(oldVersion, bumpType);

  if (currentPrereleaseTag === prereleaseTag) {
    return `${nextCoreVersion}-${prereleaseTag}.${String(currentPrereleaseNumber + 1)}`;
  }

  return `${nextCoreVersion}-${prereleaseTag}.0`;
}

function getStableCoreVersion(oldVersion: string) {
  const parsedVersion = parse(oldVersion, { loose: true });

  if (!parsedVersion) {
    throw new Error(`Invalid version: ${oldVersion}`);
  }

  return parsedVersion;
}

function getCoreVersionString(oldVersion: string) {
  const parsedVersion = getStableCoreVersion(oldVersion);

  return `${String(parsedVersion.major)}.${String(parsedVersion.minor)}.${String(parsedVersion.patch)}`;
}

function incrementVersion(oldVersion: string, releaseType: VersionBumpType) {
  const updatedVersion = inc(oldVersion, releaseType);

  if (!updatedVersion) {
    throw new Error(`Failed to increment version: ${oldVersion}`);
  }

  return updatedVersion;
}

function getNextPrereleaseCoreVersion(
  oldVersion: string,
  bumpType: VersionBumpType,
) {
  const parsedVersion = getStableCoreVersion(oldVersion);
  const coreVersion = getCoreVersionString(oldVersion);

  if (bumpType === 'patch') {
    return coreVersion;
  }

  if (bumpType === 'minor') {
    return parsedVersion.patch === 0
      ? coreVersion
      : incrementVersion(coreVersion, 'minor');
  }

  return parsedVersion.minor === 0 && parsedVersion.patch === 0
    ? coreVersion
    : incrementVersion(coreVersion, 'major');
}
