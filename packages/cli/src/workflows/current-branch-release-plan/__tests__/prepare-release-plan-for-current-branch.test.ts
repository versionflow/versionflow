import type { ValidationProblemGroup } from '../../../shared/types/validation-problem-group.js';
import path from 'node:path';
import { assert, beforeEach, describe, expect, test, vi } from 'vitest';

import type { FlowState, VersionflowConfig } from '@versionflow/config';
import type { ChangesetReleasePlan } from '../../../shared/types/release.js';
import type * as GitModule from '../../../effects/git/index.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import type { getChangesetsReleasePlan } from '../get-changesets-release-plan.js';
import { prepareReleasePlanForCurrentBranch } from '../prepare-release-plan-for-current-branch.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

const mocks = vi.hoisted(() => ({
  readCurrentBranch: vi.fn<typeof GitModule.readCurrentBranch>(),
  readWorkspacePackages: vi.fn<typeof WorkspaceModule.readWorkspacePackages>(),
  getChangesetsReleasePlan: vi.fn<typeof getChangesetsReleasePlan>(),
}));

const CONFIG_ABSOLUTE_PATH = path.join(
  process.cwd(),
  '.versionflow',
  'config.json',
);

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['a'] },
  },
};

/** `a` and `b` must share a version. */
const LINKED_CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['a', 'b'],
      sameVersionPackages: [['a', 'b']],
    },
  },
};

const PACKAGES_STATE: PackagesState = {
  a: {
    absoluteDirPath: '/ws/a',
    packageJson: { name: 'a', version: '1.0.0' },
    dependencies: {},
  },
};

/** One patch changeset for `a`, released as stable by the `main` flow. */
const CHANGESETS_RELEASE_PLAN: ChangesetReleasePlan = {
  main: {
    releaseStage: 'stable',
    changesets: [
      {
        packages: ['a'],
        bumpType: 'patch',
        changelogCategoryLabel: 'Fixes',
        message: 'fix',
        absoluteFilePath: '/ws/.versionflow/main/fix.md',
      },
    ],
  },
};

vi.mock('../../../effects/git/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  readCurrentBranch: mocks.readCurrentBranch,
}));
vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: mocks.readWorkspacePackages,
}));
vi.mock('../get-changesets-release-plan.js', () => ({
  getChangesetsReleasePlan: mocks.getChangesetsReleasePlan,
}));

describe('prepareReleasePlanForCurrentBranch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readCurrentBranch.mockResolvedValue({ branch: 'main' });
    mocks.readWorkspacePackages.mockResolvedValue(PACKAGES_STATE);
    mocks.getChangesetsReleasePlan.mockResolvedValue({
      changesetsReleasePlan: CHANGESETS_RELEASE_PLAN,
    });
  });

  test('plans for the current git branch by default', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      undefined,
      'version',
    );

    expect(mocks.readCurrentBranch).toHaveBeenCalledOnce();
    expect(mocks.readCurrentBranch).toHaveBeenCalledWith({
      blockTimeout: false,
    });
    expect(result).toMatchObject({ flows: ['main'], currentBranch: 'main' });
  });

  test('a current-branch problem is reported before the branch check', async () => {
    mocks.readCurrentBranch.mockResolvedValueOnce({
      problem: { message: 'm' },
    });

    await expect(
      prepareReleasePlanForCurrentBranch(CONFIG, {}, undefined, 'version'),
    ).resolves.toEqual({ problem: { message: 'm' } });

    expect(mocks.readCurrentBranch).toHaveBeenCalledWith({
      blockTimeout: false,
    });
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.getChangesetsReleasePlan).not.toHaveBeenCalled();
  });

  test('plans for the override without asking git for the branch', async () => {
    const releaseNextConfig: VersionflowConfig = {
      releaseFlows: {
        main: { type: 'stable', releaseBranch: 'release/next', include: ['a'] },
      },
    };

    const result = await prepareReleasePlanForCurrentBranch(
      releaseNextConfig,
      {},
      undefined,
      'status',
      'release/next',
    );

    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      flows: ['main'],
      currentBranch: 'release/next',
    });
  });

  test('a wrong override branch is reported as given by --branch, for the command being run', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      undefined,
      'status',
      'release/next',
    );

    assert('problem' in result);
    expect(stripAnsi(result.problem.message)).toBe(
      'Cannot run "status" command for branch "release/next" given by --branch. \n' +
        '  Flow "main": allowed branch(es): main\n' +
        '\n' +
        'Pass a valid branch for the selected flow(s) to --branch and retry.',
    );
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
  });

  test('an unknown flow is reported before the branch is read', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      ['nope'],
      'version',
    );

    expect(result).toEqual({
      problem: { message: expect.stringContaining('nope') as unknown },
    });
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
  });

  test('a wrong branch is reported before the workspace is read', async () => {
    mocks.readCurrentBranch.mockResolvedValueOnce({ branch: 'feature' });

    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      undefined,
      'version',
    );

    assert('problem' in result);
    expect(stripAnsi(result.problem.message)).toBe(
      'Cannot run "version" command from branch "feature". \n' +
        '  Flow "main": allowed branch(es): main\n' +
        '\n' +
        'Please switch to a valid branch for the selected flow(s) and retry.',
    );
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.getChangesetsReleasePlan).not.toHaveBeenCalled();
  });

  // `b` is missing from the workspace, which also leaves the linked batch on
  // two versions: only the flow-packages group comes back.
  test('a flow-packages problem group is returned before the same-version check', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      LINKED_CONFIG,
      {},
      ['main'],
      'version',
    );

    assert('problemGroups' in result);
    expect(result.problemGroups).toEqual([
      {
        fileAbsolutePath: CONFIG_ABSOLUTE_PATH,
        activity: 'checking release flow packages',
        problems: [
          {
            message: expect.any(String) as unknown,
            location: { kind: 'json', value: 'releaseFlows.main.include.1' },
          },
        ],
      },
    ]);
    expect(stripAnsi(result.problemGroups[0]?.problems[0]?.message ?? '')).toBe(
      'Package "b" does not exist in the workspace.',
    );
    expect(mocks.getChangesetsReleasePlan).not.toHaveBeenCalled();
  });

  test('a same-version problem group is returned before the plan is built', async () => {
    mocks.readWorkspacePackages.mockResolvedValueOnce({
      ...PACKAGES_STATE,
      b: {
        absoluteDirPath: '/ws/b',
        packageJson: { name: 'b', version: '2.0.0' },
        dependencies: {},
      },
    });

    const result = await prepareReleasePlanForCurrentBranch(
      LINKED_CONFIG,
      {},
      undefined,
      'version',
    );

    assert('problemGroups' in result);
    expect(result.problemGroups).toEqual([
      {
        fileAbsolutePath: CONFIG_ABSOLUTE_PATH,
        activity: 'checking linked package versions',
        problems: [{ message: expect.any(String) as unknown }],
      },
    ]);
    expect(stripAnsi(result.problemGroups[0]?.problems[0]?.message ?? '')).toBe(
      'Packages linked by "sameVersionPackages" must be on the same version before a release:\n' +
        '    releaseFlows.main.sameVersionPackages.0\n' +
        '      a  1.0.0\n' +
        '      b  2.0.0',
    );
    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith(
      process.cwd(),
    );
    expect(mocks.getChangesetsReleasePlan).not.toHaveBeenCalled();
  });

  test('changeset problem groups are returned unchanged, and nothing is planned', async () => {
    const changesetProblems: { problemGroups: ValidationProblemGroup[] } = {
      problemGroups: [
        {
          fileAbsolutePath: '/ws/.versionflow/main/a.md',
          activity: 'validating changeset',
          problems: [{ message: 'bad' }],
        },
      ],
    };
    mocks.getChangesetsReleasePlan.mockResolvedValueOnce(changesetProblems);

    await expect(
      prepareReleasePlanForCurrentBranch(CONFIG, {}, undefined, 'version'),
    ).resolves.toBe(changesetProblems);
  });

  test('plans the changesets it read, and returns the plan with flows, branch and packages', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      undefined,
      'version',
    );

    expect(result).toEqual({
      flows: ['main'],
      currentBranch: 'main',
      packagesState: PACKAGES_STATE,
      releasePlan: {
        packagesToRelease: {
          a: {
            oldVersion: '1.0.0',
            newVersion: '1.0.1',
            pkgJsonAbsolutePath: '/ws/a/package.json',
            changelogAbsolutePath: '/ws/a/CHANGELOG.md',
            releaseMessagesPerCategory: { Fixes: ['fix'] },
          },
        },
        versionSpecifiersToUpdate: {},
        changesetPathsToRemove: ['/ws/.versionflow/main/fix.md'],
        updatedFlowStates: {},
      },
      changesetsReleasePlan: CHANGESETS_RELEASE_PLAN,
      packageBumps: { a: { bumpType: 'patch', reasons: ['changeset'] } },
    });
  });

  // The prerelease version comes from the config's flow, and the released
  // changesets are added to the ones the given flow state already lists.
  test('plans with the config and flow states it was given', async () => {
    const prereleaseConfig: VersionflowConfig = {
      releaseFlows: {
        main: {
          type: 'prerelease',
          stableReleaseBranch: 'main',
          prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
          include: ['a'],
        },
      },
    };
    const flowStates: Record<string, FlowState> = {
      main: { stages: { next: { releasedChangesets: ['a.md'] } } },
    };
    mocks.readCurrentBranch.mockResolvedValueOnce({ branch: 'next' });
    mocks.getChangesetsReleasePlan.mockResolvedValueOnce({
      changesetsReleasePlan: {
        main: {
          prereleaseTag: 'next',
          releaseStage: 'next',
          changesets: CHANGESETS_RELEASE_PLAN['main']?.changesets ?? [],
        },
      },
    });

    const result = await prepareReleasePlanForCurrentBranch(
      prereleaseConfig,
      flowStates,
      ['main'],
      'version',
    );

    expect(result).toMatchObject({
      flows: ['main'],
      currentBranch: 'next',
      releasePlan: {
        packagesToRelease: { a: { newVersion: '1.1.0-next.0' } },
        changesetPathsToRemove: [],
        updatedFlowStates: {
          main: {
            stages: { next: { releasedChangesets: ['a.md', 'fix.md'] } },
          },
        },
      },
    });
    expect(result).not.toHaveProperty('config');
  });

  test('reads the packages of the workspace root once, and returns them', async () => {
    const result = await prepareReleasePlanForCurrentBranch(
      CONFIG,
      {},
      undefined,
      'version',
    );

    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith(
      process.cwd(),
    );
    expect(result).toMatchObject({ packagesState: PACKAGES_STATE });
  });

  test('a rejected workspace read rejects before the changesets are read', async () => {
    const error = new Error('no name');
    mocks.readWorkspacePackages.mockRejectedValueOnce(error);

    await expect(
      prepareReleasePlanForCurrentBranch(CONFIG, {}, undefined, 'version'),
    ).rejects.toBe(error);

    expect(mocks.getChangesetsReleasePlan).not.toHaveBeenCalled();
  });
});
