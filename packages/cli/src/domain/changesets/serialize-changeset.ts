import type { UnsavedChangeset } from '../../shared/types/changeset.js';
import yaml from 'js-yaml';

export function serializeChangeset(changeset: UnsavedChangeset): string {
  const frontMatter = yaml.dump({
    bumpType: changeset.bumpType,
    changelogCategoryLabel: changeset.changelogCategoryLabel,
    excludeFromChangelog: changeset.excludeFromChangelog,
    packages: changeset.packages,
  });

  const fileContent =
    '---\n' + frontMatter + '---\n\n' + changeset.message + '\n';

  return fileContent;
}
