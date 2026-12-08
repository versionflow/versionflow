import { describe, expect, it } from 'vitest';

import { updateBehindCount } from '../update-behind-count.js';

describe('updateBehindCount', () => {
  it('rewrites only the text between the behind markers', () => {
    expect(
      updateBehindCount(
        'Above\n<!-- versionflow:behind:start -->\n<!-- versionflow:behind:end -->\nBelow',
        { behindCount: 3, baseBranch: 'main' },
      ),
    ).toBe(
      'Above\n<!-- versionflow:behind:start -->\n_3 commits on `main` are not in this release._\n<!-- versionflow:behind:end -->\nBelow',
    );
  });

  it('removes the line when nothing is behind', () => {
    expect(
      updateBehindCount(
        '<!-- versionflow:behind:start -->\n_3 commits on `main` are not in this release._\n<!-- versionflow:behind:end -->',
        { behindCount: 0, baseBranch: 'main' },
      ),
    ).toBe(
      '<!-- versionflow:behind:start -->\n<!-- versionflow:behind:end -->',
    );
  });

  it('returns a body without the markers unchanged', () => {
    expect(
      updateBehindCount('Hand written', {
        behindCount: 3,
        baseBranch: 'main',
      }),
    ).toBe('Hand written');
  });
});
