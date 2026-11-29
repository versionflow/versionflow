import { describe, expect, test } from 'vitest';

import { serializeChangeset } from '../serialize-changeset.js';

const BASE_CHANGESET = {
  bumpType: 'minor' as const,
  packages: ['pkg-a', 'pkg-b'],
  message: 'Add new feature',
};

describe('serializeChangeset', () => {
  test('returns the exact bytes', () => {
    expect(serializeChangeset(BASE_CHANGESET)).toBe(
      '---\nbumpType: minor\npackages:\n  - pkg-a\n  - pkg-b\n---\n\nAdd new feature\n',
    );
  });

  test('content includes changelogCategoryLabel when provided', () => {
    const content = serializeChangeset({
      ...BASE_CHANGESET,
      changelogCategoryLabel: 'Features',
    });

    expect(content).toContain('changelogCategoryLabel: Features');
  });

  test('content includes excludeFromChangelog when set', () => {
    const content = serializeChangeset({
      message: 'Bump eslint to v10',
      packages: ['pkg-a'],
      excludeFromChangelog: true,
    });

    expect(content).toContain('excludeFromChangelog: true');
    expect(content).not.toContain('bumpType');
    expect(content).not.toContain('changelogCategoryLabel');
  });
});
