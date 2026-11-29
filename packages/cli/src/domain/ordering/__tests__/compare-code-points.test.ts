import { describe, expect, it } from 'vitest';

import { compareCodePoints } from '../compare-code-points.js';

describe('compareCodePoints', () => {
  it('orders by code point, not by locale', () => {
    expect(
      ['b.md', 'a.md', 'B.md', '_.md', 'ä.md'].sort(compareCodePoints),
    ).toEqual(['B.md', '_.md', 'a.md', 'b.md', 'ä.md']);
  });

  it('returns 0 for equal strings', () => {
    expect(compareCodePoints('a.md', 'a.md')).toBe(0);
  });
});
