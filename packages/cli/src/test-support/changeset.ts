import type { Changeset } from '../shared/types/changeset.js';

/**
 * A changeset read from `absoluteFilePath`: a minor bump under `Features` with
 * the message `A change`, unless `overrides` says otherwise.
 */
export function changeset(
  absoluteFilePath: string,
  packages: string[],
  overrides: Partial<Changeset> = {},
): Changeset {
  return {
    bumpType: 'minor',
    changelogCategoryLabel: 'Features',
    packages,
    message: 'A change',
    absoluteFilePath,
    ...overrides,
  };
}
