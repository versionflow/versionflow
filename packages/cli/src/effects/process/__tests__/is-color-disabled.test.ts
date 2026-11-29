import { describe, expect, test } from 'vitest';

import { isColorDisabled } from '../is-color-disabled.js';

describe('isColorDisabled', () => {
  test('is true when NO_COLOR is set to a non-empty value', () => {
    expect(isColorDisabled({ NO_COLOR: '1' })).toBe(true);
    expect(isColorDisabled({ NO_COLOR: 'false' })).toBe(true);
  });

  test('is false when NO_COLOR is unset', () => {
    expect(isColorDisabled({})).toBe(false);
  });

  test('is false when NO_COLOR is an empty string', () => {
    expect(isColorDisabled({ NO_COLOR: '' })).toBe(false);
  });

  test('wins over FORCE_COLOR and CI variables', () => {
    expect(
      isColorDisabled({
        NO_COLOR: '1',
        FORCE_COLOR: '3',
        GITHUB_ACTIONS: 'true',
      }),
    ).toBe(true);
  });
});
