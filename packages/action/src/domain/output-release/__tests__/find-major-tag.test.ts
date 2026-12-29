import { describe, expect, it } from 'vitest';
import { findMajorTag } from '../find-major-tag.js';

describe('findMajorTag', () => {
  it('names the major tag and gives the sha of the highest exact tag of that major', () => {
    expect(
      findMajorTag({
        version: '1.0.1',
        tags: [
          { name: 'v1.0.0', sha: 'a' },
          { name: 'v1.2.0', sha: 'b' },
          { name: 'v1.10.0', sha: 'c' },
          { name: 'v2.0.0', sha: 'd' },
          { name: 'v1', sha: 'a' },
        ],
      }),
    ).toEqual({ name: 'v1', sha: 'c', exactTag: 'v1.10.0' });
  });

  it('returns undefined when no exact tag of that major exists', () => {
    expect(
      findMajorTag({ version: '3.0.0', tags: [{ name: 'v2.0.0', sha: 'd' }] }),
    ).toBeUndefined();
  });
});
