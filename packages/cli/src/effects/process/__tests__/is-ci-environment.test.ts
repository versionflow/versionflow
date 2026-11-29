import { describe, expect, test } from 'vitest';

import { isCiEnvironment } from '../is-ci-environment.js';

describe('isCiEnvironment', () => {
  test('is false when CI is not set', () => {
    expect(isCiEnvironment({})).toBe(false);
  });

  test.each(['', '0', 'false', 'False', 'FALSE', ' false '])(
    'is false when CI is %j',
    (value) => {
      expect(isCiEnvironment({ CI: value })).toBe(false);
    },
  );

  test.each(['1', 'true', 'TRUE', 'yes', 'woodpecker'])(
    'is true when CI is %j',
    (value) => {
      expect(isCiEnvironment({ CI: value })).toBe(true);
    },
  );
});
