import { describe, expect, it } from 'vitest';
import { describeReleaseBranch } from '../describe-release-branch.js';

const CUT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

describe('describeReleaseBranch', () => {
  it('accepts a single commit on top of the base branch', () => {
    expect(
      describeReleaseBranch({
        parents: [CUT],
        parentOnBase: true,
        message: `Release main\n\nCut: ${CUT}\n`,
        baseBranch: 'main',
      }),
    ).toEqual({ ok: true, cut: CUT });
  });

  it.each([
    {
      name: 'a merge commit',
      parents: [CUT, OTHER],
      parentOnBase: true,
      message: `Release main\n\nCut: ${CUT}\n`,
      reason: 'The branch is not a single commit on top of main.',
    },
    {
      name: 'a parent outside the base branch',
      parents: [CUT],
      parentOnBase: false,
      message: `Release main\n\nCut: ${CUT}\n`,
      reason: 'The branch is not a single commit on top of main.',
    },
    {
      name: 'a message without a trailer',
      parents: [CUT],
      parentOnBase: true,
      message: 'Release main\n',
      reason: 'The release commit has no Cut trailer.',
    },
    {
      name: 'a trailer naming another commit',
      parents: [CUT],
      parentOnBase: true,
      message: `Release main\n\nCut: ${OTHER}\n`,
      reason: "The Cut trailer does not match the commit's parent.",
    },
  ])('rejects $name', ({ parents, parentOnBase, message, reason }) => {
    expect(
      describeReleaseBranch({
        parents,
        parentOnBase,
        message,
        baseBranch: 'main',
      }),
    ).toEqual({ ok: false, reason });
  });
});
