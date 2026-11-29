import type { ChangeDetails } from '../../shared/types/change-details.js';
import type { ChangePreset } from '@versionflow/config';

export function getChangeDetailsFromPreset(
  preset: ChangePreset,
): ChangeDetails {
  if (preset.excludeFromChangelog === true) {
    return { excludeFromChangelog: true };
  }

  // Config validation guarantees both fields on a preset that is not excluded.
  if (!preset.bumpType || !preset.changelogCategoryLabel) {
    throw new Error(
      'A change preset that is not excluded from the changelog must define "bumpType" and "changelogCategoryLabel". This is likely a bug in VersionFlow. Please report it to the maintainers.',
    );
  }

  return {
    bumpType: preset.bumpType,
    changelogCategoryLabel: preset.changelogCategoryLabel,
  };
}
