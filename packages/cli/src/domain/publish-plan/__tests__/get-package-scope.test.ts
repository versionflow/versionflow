import { describe, expect, test } from 'vitest';

import { getPackageScope } from '../get-package-scope.js';

describe('getPackageScope', () => {
  test('reads the scope of a scoped package', () => {
    expect(getPackageScope('@versionflow/cli')).toBe('@versionflow');
  });

  test('returns undefined for an unscoped package', () => {
    expect(getPackageScope('versionflow')).toBeUndefined();
  });

  test('returns undefined for a leading @ with no scope separator', () => {
    expect(getPackageScope('@versionflow')).toBeUndefined();
  });
});
