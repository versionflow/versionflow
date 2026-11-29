import { describe, expect, test } from 'vitest';

import { highestBumpType } from '../highest-bump-type.js';

describe('highestBumpType', () => {
  test('major outranks everything', () => {
    expect(highestBumpType('major', 'minor')).toBe('major');
    expect(highestBumpType('patch', 'major')).toBe('major');
  });

  test('minor outranks patch', () => {
    expect(highestBumpType('minor', 'patch')).toBe('minor');
    expect(highestBumpType('patch', 'minor')).toBe('minor');
  });

  test('returns the shared value when both are equal', () => {
    expect(highestBumpType('patch', 'patch')).toBe('patch');
    expect(highestBumpType('major', 'major')).toBe('major');
  });
});
