import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { collectBaseBranchCandidates } from '../collect-base-branch-candidates.js';

const STABLE_CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-a'],
    },
  },
};

const PRERELEASE_CONFIG: VersionflowConfig = {
  releaseFlows: {
    app: {
      type: 'prerelease',
      stableReleaseBranch: 'main',
      prereleaseStages: {
        next: { tag: 'next', releaseBranch: 'release/next' },
        alpha: { tag: 'alpha', releaseBranch: 'release/alpha' },
      },
      include: ['pkg-a'],
    },
  },
};

describe('collectBaseBranchCandidates', () => {
  test('collects the release branch of a stable flow', () => {
    expect(
      collectBaseBranchCandidates({
        config: STABLE_CONFIG,
        currentBranch: 'feat/x',
        remotes: [],
      }),
    ).toEqual(['main']);
  });

  test('collects the stable branch and every stage branch of a prerelease flow', () => {
    expect(
      collectBaseBranchCandidates({
        config: PRERELEASE_CONFIG,
        currentBranch: 'feat/x',
        remotes: [],
      }),
    ).toEqual(['main', 'release/next', 'release/alpha']);
  });

  test('drops the local ref for the current branch but keeps its remote', () => {
    const candidates = collectBaseBranchCandidates({
      config: STABLE_CONFIG,
      currentBranch: 'main',
      remotes: ['origin'],
    });

    expect(candidates).toEqual(['origin/main']);
  });

  test('orders every local candidate before every remote one', () => {
    expect(
      collectBaseBranchCandidates({
        config: PRERELEASE_CONFIG,
        currentBranch: 'feat/x',
        remotes: ['origin'],
      }),
    ).toEqual([
      'main',
      'release/next',
      'release/alpha',
      'origin/main',
      'origin/release/next',
      'origin/release/alpha',
    ]);
  });

  test('keeps every local candidate when there is no current branch to exclude', () => {
    // An unborn HEAD (fresh `git init`, no commits) and a detached checkout
    // both report no current branch name — there is nothing for a release
    // branch to collide with, so none of the local candidates are dropped.
    expect(
      collectBaseBranchCandidates({
        config: STABLE_CONFIG,
        currentBranch: undefined,
        remotes: [],
      }),
    ).toEqual(['main']);
  });

  test('deduplicates a branch named by more than one flow', () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        internal: { type: 'stable', releaseBranch: 'main', include: ['pkg-b'] },
      },
    };

    expect(
      collectBaseBranchCandidates({
        config,
        currentBranch: 'feat/x',
        remotes: [],
      }),
    ).toEqual(['main']);
  });
});
