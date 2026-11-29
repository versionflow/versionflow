import type { VersionBumpType } from '@versionflow/config';

/**
 * A changeset's front matter once it passes `changesetFrontMatterSchema`.
 * Written out so that shared/ does not depend on the schema; the schema is
 * checked against it with `satisfies`.
 */
export type ChangesetFrontMatter = {
  bumpType?: VersionBumpType;
  packages: string[];
  changelogCategoryLabel?: string;
  excludeFromChangelog?: boolean;
};

export type UnsavedChangeset = ChangesetFrontMatter & {
  message: string;
};

export type Changeset = UnsavedChangeset & {
  absoluteFilePath: string;
};

/** A changeset `changeset` wrote, and the flow whose directory it is in. */
export type WrittenChangeset = {
  flow: string;
  changeset: Changeset;
};
