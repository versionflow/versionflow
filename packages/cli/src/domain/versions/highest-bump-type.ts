import type { VersionBumpType } from '@versionflow/config';

const BUMP_TYPE_RANK: Record<VersionBumpType, number> = {
  patch: 0,
  minor: 1,
  major: 2,
};

/**
 * The higher of two bump types, ordered `patch < minor < major`.
 */
export function highestBumpType(
  a: VersionBumpType,
  b: VersionBumpType,
): VersionBumpType {
  return BUMP_TYPE_RANK[a] >= BUMP_TYPE_RANK[b] ? a : b;
}
