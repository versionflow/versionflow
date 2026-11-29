import { describe, expect, test } from 'vitest';

import type { ChangesetReleasePlan } from '../../../shared/types/release.js';
import type { VersionflowConfig } from '@versionflow/config';
import { getUpdatedFlowStatesForRelease } from '../get-updated-flow-states-for-release.js';
import { changeset } from '../../../test-support/changeset.js';

const RELEASE_FLOWS: VersionflowConfig['releaseFlows'] = {
  stable: { type: 'stable', releaseBranch: 'main', include: ['a'] },
  pre: {
    type: 'prerelease',
    include: ['b'],
    stableReleaseBranch: 'main',
    prereleaseStages: {
      next: { tag: 'next', releaseBranch: 'release/next' },
    },
  },
};

describe('getUpdatedFlowStatesForRelease', () => {
  test('returns no state for a stable flow', () => {
    const plan: ChangesetReleasePlan = {
      stable: {
        releaseStage: 'stable',
        changesets: [changeset('/repo/.versionflow/flow/a.md', ['a'])],
      },
    };

    expect(getUpdatedFlowStatesForRelease(plan, {}, RELEASE_FLOWS)).toEqual({});
  });

  test('records the changesets a prerelease stage released', () => {
    const plan: ChangesetReleasePlan = {
      pre: {
        prereleaseTag: 'next',
        releaseStage: 'next',
        changesets: [changeset('/repo/.versionflow/flow/b.md', ['a'])],
      },
    };

    expect(getUpdatedFlowStatesForRelease(plan, {}, RELEASE_FLOWS)).toEqual({
      pre: { stages: { next: { releasedChangesets: ['b.md'] } } },
    });
  });

  test('empties the stages of a prerelease flow on its stable release', () => {
    const plan: ChangesetReleasePlan = {
      pre: {
        releaseStage: 'stable',
        changesets: [changeset('/repo/.versionflow/flow/b.md', ['a'])],
      },
    };

    expect(
      getUpdatedFlowStatesForRelease(
        plan,
        { pre: { stages: { next: { releasedChangesets: ['b.md'] } } } },
        RELEASE_FLOWS,
      ),
    ).toEqual({ pre: { stages: {} } });
  });

  test('records a release of a flow and a stage named like Object properties', () => {
    const plan: ChangesetReleasePlan = {
      constructor: {
        prereleaseTag: 'next',
        releaseStage: 'toString',
        changesets: [changeset('/repo/.versionflow/flow/b.md', ['a'])],
      },
    };

    const updated = getUpdatedFlowStatesForRelease(
      plan,
      {},
      {
        constructor: {
          type: 'prerelease' as const,
          include: ['b'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            toString: { tag: 'next', releaseBranch: 'release/next' },
          },
        },
      },
    );

    expect(Object.keys(updated)).toEqual(['constructor']);
    expect(updated['constructor']).toEqual({
      stages: { toString: { releasedChangesets: ['b.md'] } },
    });
  });

  test('adds a stage named like an Object property to a state that lacks it', () => {
    const plan: ChangesetReleasePlan = {
      pre: {
        prereleaseTag: 'next',
        releaseStage: 'constructor',
        changesets: [changeset('/repo/.versionflow/flow/b.md', ['a'])],
      },
    };

    const updated = getUpdatedFlowStatesForRelease(
      plan,
      { pre: { stages: { next: { releasedChangesets: ['a.md'] } } } },
      {
        pre: {
          type: 'prerelease',
          include: ['b'],
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'release/next' },
            constructor: { tag: 'rc', releaseBranch: 'release/rc' },
          },
        },
      },
    );

    expect(updated['pre']).toEqual({
      stages: {
        next: { releasedChangesets: ['a.md'] },
        constructor: { releasedChangesets: ['b.md'] },
      },
    });
  });
});
