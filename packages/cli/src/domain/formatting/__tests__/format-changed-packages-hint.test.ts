import { describe, expect, test } from 'vitest';

import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { formatChangedPackagesHint } from '../format-changed-packages-hint.js';

describe('formatChangedPackagesHint', () => {
  test('a failed detection says every package is listed', () => {
    expect(stripAnsi(formatChangedPackagesHint(undefined) ?? '')).toBe(
      'Could not work out which packages this branch changed, so every package is listed.',
    );
  });

  test('no base branch says only uncommitted changes are listed', () => {
    expect(
      stripAnsi(
        formatChangedPackagesHint({
          packageNames: new Set(['a']),
          baseRef: undefined,
        }) ?? '',
      ),
    ).toBe(
      'Could not work out a base branch to compare against, so only uncommitted changes are listed.',
    );
  });

  test('a detection with a base branch needs no hint', () => {
    expect(
      formatChangedPackagesHint({
        packageNames: new Set(['a']),
        baseRef: 'main',
      }),
    ).toBeUndefined();
  });
});
