import { describe, expect, test } from 'vitest';

import { formatValidateSuccess } from '../format-validate-success.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatValidateSuccess', () => {
  test('pluralizes changesets and flows', () => {
    expect(stripAnsi(formatValidateSuccess(3, 2))).toBe(
      '✓ Config and 3 changesets in 2 flows are valid.',
    );
  });

  test('uses the singular for one of each', () => {
    expect(stripAnsi(formatValidateSuccess(1, 1))).toBe(
      '✓ Config and 1 changeset in 1 flow are valid.',
    );
  });

  test('says zero changesets rather than staying silent about them', () => {
    expect(stripAnsi(formatValidateSuccess(0, 1))).toBe(
      '✓ Config and 0 changesets in 1 flow are valid.',
    );
  });
});
