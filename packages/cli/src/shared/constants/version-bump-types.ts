import type { VersionBumpType } from '@versionflow/config';

/** Every version bump type, smallest first. */
export const VERSION_BUMP_TYPES: readonly VersionBumpType[] = [
  'patch',
  'minor',
  'major',
];
