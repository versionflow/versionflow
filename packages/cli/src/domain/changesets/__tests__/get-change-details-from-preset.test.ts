import { describe, expect, test } from 'vitest';

import { getChangeDetailsFromPreset } from '../get-change-details-from-preset.js';

describe('getChangeDetailsFromPreset', () => {
  test('takes the bump type and label from an included preset', () => {
    expect(
      getChangeDetailsFromPreset({
        description: 'A fix',
        bumpType: 'patch',
        changelogCategoryLabel: 'Fixes',
      }),
    ).toEqual({ bumpType: 'patch', changelogCategoryLabel: 'Fixes' });
  });

  test('carries only the exclusion for an excluded preset', () => {
    expect(
      getChangeDetailsFromPreset({
        description: 'Chore',
        excludeFromChangelog: true,
      }),
    ).toEqual({ excludeFromChangelog: true });
  });

  test('throws on a preset config validation should have rejected', () => {
    expect(() =>
      getChangeDetailsFromPreset({ description: 'Broken', bumpType: 'patch' }),
    ).toThrow(/likely a bug/);
  });
});
