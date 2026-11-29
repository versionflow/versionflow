import { LATEST_DIST_TAG } from '../../shared/constants/latest-dist-tag.js';
import semver from 'semver';

/**
 * Whether publishing `version` under `tag` would move the registry's `latest`
 * to a lower version. Only `latest` is guarded; a registry without `latest`,
 * or a version either side that is not valid SemVer, is never a regression.
 */
export function isLatestTagRegression({
  tag,
  version,
  registryLatest,
}: {
  tag: string;
  version: string;
  registryLatest: string | undefined;
}): boolean {
  return (
    tag === LATEST_DIST_TAG &&
    registryLatest !== undefined &&
    semver.valid(registryLatest) !== null &&
    semver.valid(version) !== null &&
    semver.lt(version, registryLatest)
  );
}
