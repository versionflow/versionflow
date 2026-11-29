import { describe, expect, test } from 'vitest';

import { parsePublishedPackageInfo } from '../parse-published-package-info.js';

describe('parsePublishedPackageInfo', () => {
  test('reads versions and dist-tags from the two-field object', () => {
    expect(
      parsePublishedPackageInfo(
        '{"versions":["1.0.0","2.0.0"],"dist-tags":{"latest":"2.0.0","v1-lts":"1.0.0"}}',
      ),
    ).toEqual({
      versions: ['1.0.0', '2.0.0'],
      distTags: { latest: '2.0.0', 'v1-lts': '1.0.0' },
    });
  });

  test('accepts a bare string for a single version', () => {
    expect(
      parsePublishedPackageInfo(
        '{"versions":"1.0.0","dist-tags":{"latest":"1.0.0"}}',
      ),
    ).toEqual({ versions: ['1.0.0'], distTags: { latest: '1.0.0' } });
  });

  test('returns nothing for empty output', () => {
    expect(parsePublishedPackageInfo('  \n')).toEqual({
      versions: [],
      distTags: {},
    });
  });

  test('ignores fields of an unexpected shape', () => {
    expect(
      parsePublishedPackageInfo(
        '{"versions":[1,"1.0.0"],"dist-tags":{"latest":1,"next":"2.0.0-next.0"}}',
      ),
    ).toEqual({ versions: ['1.0.0'], distTags: { next: '2.0.0-next.0' } });
  });
});
