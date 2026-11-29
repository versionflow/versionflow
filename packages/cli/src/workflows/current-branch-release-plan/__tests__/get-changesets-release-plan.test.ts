import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Changeset } from '../../../shared/types/changeset.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type {
  CommonProblem,
  FlowState,
  VersionflowConfig,
} from '@versionflow/config';
import { getChangesetsReleasePlan } from '../get-changesets-release-plan.js';
import {
  listChangesetsForFlow,
  readAndValidateChangesets,
} from '../../read-changesets/index.js';
import type * as ReadChangesetsModule from '../../read-changesets/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';

vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  getWorkspaceRoot: () => '/repo',
}));

vi.mock('../../read-changesets/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ReadChangesetsModule>()),
  listChangesetsForFlow: vi.fn(),
  readAndValidateChangesets: vi.fn(),
}));

const mockedListChangesetsForFlow = vi.mocked(listChangesetsForFlow);
const mockedReadAndValidateChangesets = vi.mocked(readAndValidateChangesets);

const PACKAGES_STATE: PackagesState = {};

// Turns each requested absolute path into a fake, valid changeset so we can
// assert on the real returned changesets rather than only on call counts.
function fakeReadAndValidateChangesets(paths: string[]): {
  changesets: Changeset[];
  validationErrorsByFile: Record<string, never[]>;
} {
  return {
    changesets: paths.map((absoluteFilePath) => ({
      bumpType: 'patch',
      packages: ['pkg-a'],
      message: `changes for ${absoluteFilePath}`,
      absoluteFilePath,
    })),
    validationErrorsByFile: {},
  };
}

describe('getChangesetsReleasePlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedReadAndValidateChangesets.mockImplementation(
      (_config, _readPackages, paths) =>
        Promise.resolve(fakeReadAndValidateChangesets(paths)),
    );
  });

  test('filters out already-released changesets for a prerelease flow on a stage branch', async () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        'npm-next': {
          type: 'prerelease',
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'release/next' },
          },
          include: ['pkg-a'],
        },
      },
    };

    const flowStates: Record<string, FlowState> = {
      'npm-next': {
        stages: {
          next: { releasedChangesets: ['already-released.md'] },
        },
      },
    };

    mockedListChangesetsForFlow.mockResolvedValue([
      'already-released.md',
      'new-one.md',
    ]);

    const outcome = await getChangesetsReleasePlan(
      config,
      flowStates,
      PACKAGES_STATE,
      ['npm-next'],
      'release/next',
    );
    if (!('changesetsReleasePlan' in outcome)) {
      throw new Error('expected a plan');
    }
    const result = outcome.changesetsReleasePlan;

    expect(result['npm-next']?.releaseStage).toBe('next');
    expect(result['npm-next']?.prereleaseTag).toBe('next');

    const changesets = result['npm-next']?.changesets ?? [];
    expect(changesets).toHaveLength(1);
    expect(changesets[0]?.absoluteFilePath.endsWith('new-one.md')).toBe(true);
    expect(
      changesets.some((changeset) =>
        changeset.absoluteFilePath.endsWith('already-released.md'),
      ),
    ).toBe(false);
  });

  test('includes all changesets for a stable release regardless of releasedChangesets', async () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a'],
        },
      },
    };

    // Even if a "stable" stage entry exists with released changesets, the
    // stable branch of the ternary must ignore it entirely.
    const flowStates: Record<string, FlowState> = {
      stable: {
        stages: {
          stable: { releasedChangesets: ['old.md'] },
        },
      },
    };

    mockedListChangesetsForFlow.mockResolvedValue(['old.md', 'new.md']);

    const outcome = await getChangesetsReleasePlan(
      config,
      flowStates,
      PACKAGES_STATE,
      ['stable'],
      'main',
    );
    if (!('changesetsReleasePlan' in outcome)) {
      throw new Error('expected a plan');
    }
    const stable = outcome.changesetsReleasePlan['stable'];

    expect(stable?.releaseStage).toBe('stable');
    expect(stable?.prereleaseTag).toBeUndefined();

    const changesets = stable?.changesets ?? [];
    expect(changesets).toHaveLength(2);

    const fileNames = changesets
      .map((changeset) => changeset.absoluteFilePath.split('/').pop())
      .sort();
    expect(fileNames).toEqual(['new.md', 'old.md']);
  });

  test('returns a problem group when a changeset fails validation', async () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a'],
        },
      },
    };

    const flowStates: Record<string, FlowState> = {};
    const problem: CommonProblem = {
      message: 'Property is required if "excludeFromChangelog" is not "true"',
      location: { kind: 'json', value: 'bumpType' },
    };

    mockedListChangesetsForFlow.mockResolvedValue(['invalid.md']);
    mockedReadAndValidateChangesets.mockResolvedValue({
      changesets: [],
      validationErrorsByFile: {
        '/repo/.versionflow/stable/invalid.md': [problem],
      },
    });

    await expect(
      getChangesetsReleasePlan(
        config,
        flowStates,
        PACKAGES_STATE,
        ['stable'],
        'main',
      ),
    ).resolves.toEqual({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/stable/invalid.md',
          activity: 'validating changeset',
          problems: [problem],
        },
      ],
    });
  });

  test('returns one group per invalid file, in flow order, after reading every flow', async () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        web: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
        core: { type: 'stable', releaseBranch: 'main', include: ['pkg-b'] },
      },
    };

    mockedListChangesetsForFlow.mockImplementation((flow) =>
      Promise.resolve([`valid-${flow}.md`, `invalid-${flow}.md`]),
    );
    mockedReadAndValidateChangesets.mockImplementation(
      (_config, _readPackages, paths) => {
        const [validPath = '', invalidPath = ''] = paths;
        return Promise.resolve({
          changesets: [],
          validationErrorsByFile: {
            [validPath]: [],
            [invalidPath]: [{ message: `bad ${invalidPath}` }],
          },
        });
      },
    );

    const outcome = await getChangesetsReleasePlan(
      config,
      {},
      PACKAGES_STATE,
      ['web', 'core'],
      'main',
    );

    expect(mockedReadAndValidateChangesets.mock.calls).toEqual([
      [
        config,
        expect.any(Function),
        [
          '/repo/.versionflow/web/valid-web.md',
          '/repo/.versionflow/web/invalid-web.md',
        ],
      ],
      [
        config,
        expect.any(Function),
        [
          '/repo/.versionflow/core/valid-core.md',
          '/repo/.versionflow/core/invalid-core.md',
        ],
      ],
    ]);
    for (const [passedConfig, readPackages] of mockedReadAndValidateChangesets
      .mock.calls) {
      expect(passedConfig).toBe(config);
      await expect(readPackages()).resolves.toBe(PACKAGES_STATE);
    }
    expect(outcome).toEqual({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/web/invalid-web.md',
          activity: 'validating changeset',
          problems: [{ message: 'bad /repo/.versionflow/web/invalid-web.md' }],
        },
        {
          fileAbsolutePath: '/repo/.versionflow/core/invalid-core.md',
          activity: 'validating changeset',
          problems: [
            { message: 'bad /repo/.versionflow/core/invalid-core.md' },
          ],
        },
      ],
    });
  });

  test('has no plan for a flow that was not asked for but is named like an Object property', async () => {
    const config: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['pkg-a'],
        },
      },
    };

    mockedListChangesetsForFlow.mockResolvedValue(['new.md']);

    const outcome = await getChangesetsReleasePlan(
      config,
      {},
      PACKAGES_STATE,
      ['stable'],
      'main',
    );
    if (!('changesetsReleasePlan' in outcome)) {
      throw new Error('expected a plan');
    }

    expect(outcome.changesetsReleasePlan['constructor']).toBeUndefined();
    expect(outcome.changesetsReleasePlan['toString']).toBeUndefined();
  });
});
