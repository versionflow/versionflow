import { describe, expect, test } from 'vitest';

import type { ReleaseFlow } from '@versionflow/config';
import { resolveReleaseStageForBranch } from '../resolve-release-stage-for-branch.js';

const STABLE_FLOW: ReleaseFlow = {
  type: 'stable',
  releaseBranch: 'main',
  include: ['pkg-a'],
};

const PRERELEASE_FLOW: ReleaseFlow = {
  type: 'prerelease',
  stableReleaseBranch: 'stable',
  prereleaseStages: {
    next: { tag: 'next', releaseBranch: 'main' },
    alpha: { tag: 'alpha', releaseBranch: 'alpha-branch' },
  },
  include: ['pkg-b'],
};

describe('resolveReleaseStageForBranch', () => {
  test('stable flow always resolves to the stable stage with no tag', () => {
    expect(resolveReleaseStageForBranch('flow', STABLE_FLOW, 'main')).toEqual({
      releaseStage: 'stable',
    });
  });

  test('prerelease flow on the stable release branch resolves to stable', () => {
    expect(
      resolveReleaseStageForBranch('flow', PRERELEASE_FLOW, 'stable'),
    ).toEqual({ releaseStage: 'stable' });
  });

  test('prerelease flow on a stage branch resolves to that stage and tag', () => {
    expect(
      resolveReleaseStageForBranch('flow', PRERELEASE_FLOW, 'main'),
    ).toEqual({ releaseStage: 'next', prereleaseTag: 'next' });

    expect(
      resolveReleaseStageForBranch('flow', PRERELEASE_FLOW, 'alpha-branch'),
    ).toEqual({ releaseStage: 'alpha', prereleaseTag: 'alpha' });
  });

  test('throws when the branch matches no stage in a prerelease flow', () => {
    expect(() =>
      resolveReleaseStageForBranch('flow', PRERELEASE_FLOW, 'unknown'),
    ).toThrow(/does not match any stage branch/);
  });
});
