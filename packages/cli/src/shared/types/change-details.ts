import type { VersionBumpType } from '@versionflow/config';

/**
 * What a changeset says about the change, as opposed to which packages it
 * covers. An excluded change ships nothing, so it carries neither field.
 */
export type ChangeDetails =
  | { excludeFromChangelog: true }
  | { bumpType: VersionBumpType; changelogCategoryLabel: string };
