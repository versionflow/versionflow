import { describe, expect, test } from 'vitest';

import { resolveStatusBranch } from '../resolve-status-branch.js';

describe('resolveStatusBranch', () => {
  test('leaves the branch unset when --branch is omitted', () => {
    expect(resolveStatusBranch(undefined)).toEqual({ branch: undefined });
  });

  test('returns the given branch, trimmed', () => {
    expect(resolveStatusBranch(' release/next ')).toEqual({
      branch: 'release/next',
    });
  });

  test.each(['', '   '])('rejects an empty value (%j)', (value) => {
    expect(resolveStatusBranch(value)).toEqual({
      problems: ['--branch must not be empty'],
    });
  });
});
