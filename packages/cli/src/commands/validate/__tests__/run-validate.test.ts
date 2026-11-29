import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import type * as ConfigModule from '../../../effects/config/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { loadConfig } from '../../../effects/config/index.js';
import {
  listChangesetsForFlow,
  readAndValidateChangesets,
} from '../../../workflows/read-changesets/index.js';
import type * as ReadChangesetsModule from '../../../workflows/read-changesets/index.js';
import { readWorkspacePackages } from '../../../effects/workspace/index.js';
import { runValidate } from '../run-validate.js';

vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  getWorkspaceRoot: () => '/repo',
}));

vi.mock('../../../effects/config/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigModule>()),
  loadConfig: vi.fn(),
}));

vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: vi.fn(),
}));

vi.mock(
  '../../../workflows/read-changesets/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof ReadChangesetsModule>()),
    listChangesetsForFlow: vi.fn(),
    readAndValidateChangesets: vi.fn(),
  }),
);

const mockedLoadConfig = vi.mocked(loadConfig);
const mockedListChangesetsForFlow = vi.mocked(listChangesetsForFlow);
const mockedReadAndValidateChangesets = vi.mocked(readAndValidateChangesets);
const mockedReadWorkspacePackages = vi.mocked(readWorkspacePackages);

// Holds every package `config` includes, so the flow-packages check passes.
const APP_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    dependencies: {},
    absoluteDirPath: '/repo/packages/app',
  },
};

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
    next: {
      type: 'prerelease',
      stableReleaseBranch: 'main',
      prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
      include: ['app'],
    },
  },
};

describe('runValidate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedLoadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mockedReadWorkspacePackages.mockResolvedValue(APP_STATE);
    mockedListChangesetsForFlow.mockResolvedValue([]);
    mockedReadAndValidateChangesets.mockResolvedValue({
      changesets: [],
      validationErrorsByFile: {},
    });
  });

  test('reports a missing config and checks nothing else', async () => {
    mockedLoadConfig.mockResolvedValue({
      configAbsolutePath: '/repo/.versionflow/config.json',
      configNotFound: true,
    });

    const result = await runValidate();

    expect(result.problemGroups).toHaveLength(1);
    expect(result.problemGroups[0]).toMatchObject({
      fileAbsolutePath: '/repo/.versionflow/config.json',
      activity: 'resolving config',
    });
    expect(result.problemGroups[0]?.problems[0]?.message).toContain(
      'Configuration file not found',
    );
    expect(mockedListChangesetsForFlow).not.toHaveBeenCalled();
    expect(mockedReadWorkspacePackages).not.toHaveBeenCalled();
  });

  test('reports config and flow-state problems and skips changesets', async () => {
    mockedLoadConfig.mockResolvedValue({
      configAbsolutePath: '/repo/.versionflow/config.json',
      problems: {
        config: [],
        flowStates: {
          '/repo/.versionflow/next/state.json': [{ message: 'Bad state' }],
        },
      },
    });

    const result = await runValidate();

    expect(result).toEqual({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/next/state.json',
          activity: 'resolving release flow state',
          problems: [{ message: 'Bad state' }],
        },
      ],
      changesetCount: 0,
      flowCount: 0,
    });
    expect(mockedListChangesetsForFlow).not.toHaveBeenCalled();
  });

  test('checks every changeset of every flow, in listing order, regardless of branch or release stage', async () => {
    mockedListChangesetsForFlow.mockImplementation((flow) =>
      Promise.resolve(flow === 'stable' ? ['a.md', 'b.md'] : ['c.md']),
    );

    const result = await runValidate();

    expect(mockedReadAndValidateChangesets.mock.calls).toEqual([
      [
        CONFIG,
        expect.any(Function),
        ['/repo/.versionflow/stable/a.md', '/repo/.versionflow/stable/b.md'],
      ],
      [CONFIG, expect.any(Function), ['/repo/.versionflow/next/c.md']],
    ]);
    expect(result).toEqual({
      problemGroups: [],
      changesetCount: 3,
      flowCount: 2,
    });
  });

  test('groups changeset problems by file and drops files without problems', async () => {
    mockedListChangesetsForFlow.mockImplementation((flow) =>
      Promise.resolve(flow === 'stable' ? ['a.md', 'b.md'] : []),
    );
    mockedReadAndValidateChangesets.mockResolvedValueOnce({
      changesets: [],
      validationErrorsByFile: {
        '/repo/.versionflow/stable/a.md': [],
        '/repo/.versionflow/stable/b.md': [{ message: 'Broken' }],
      },
    });

    const result = await runValidate();

    expect(result.problemGroups).toEqual([
      {
        fileAbsolutePath: '/repo/.versionflow/stable/b.md',
        activity: 'validating changeset',
        problems: [{ message: 'Broken' }],
      },
    ]);
  });

  test('loads the config of the workspace root', async () => {
    mockedListChangesetsForFlow.mockResolvedValue(['a.md']);

    const result = await runValidate();

    expect(mockedLoadConfig).toHaveBeenCalledWith('/repo');
    expect(result).toEqual({
      problemGroups: [],
      changesetCount: 2,
      flowCount: 2,
    });
  });
});

// The workspace is read once, up front, whether or not any changeset asks for
// the packages. A failed read is kept and handed to every changeset that asks;
// the run rejects with it only when no problem is reported.
describe('runValidate, workspace packages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedLoadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mockedListChangesetsForFlow.mockResolvedValue(['a.md']);
    mockedReadWorkspacePackages.mockResolvedValue(APP_STATE);
    mockedReadAndValidateChangesets.mockResolvedValue({
      changesets: [],
      validationErrorsByFile: {},
    });
  });

  test('checks the flow packages against the workspace root even when there is no changeset', async () => {
    mockedListChangesetsForFlow.mockResolvedValue([]);
    mockedReadWorkspacePackages.mockResolvedValue({});

    const result = await runValidate();

    expect(mockedReadWorkspacePackages).toHaveBeenCalledWith('/repo');
    expect(result.problemGroups.map((group) => group.activity)).toEqual([
      'checking release flow packages',
    ]);
  });

  test('hands every flow the packages it read, however often it is asked for', async () => {
    const seen: PackagesState[] = [];
    mockedReadAndValidateChangesets.mockImplementation(
      async (_config, readPackages) => {
        seen.push(await readPackages(), await readPackages());
        return { changesets: [], validationErrorsByFile: {} };
      },
    );

    await runValidate();

    expect(seen).toEqual([APP_STATE, APP_STATE, APP_STATE, APP_STATE]);
  });

  test('reports packages missing from the workspace in one group, before the changeset groups, checking every flow', async () => {
    mockedReadWorkspacePackages.mockResolvedValue({});
    mockedReadAndValidateChangesets.mockResolvedValueOnce({
      changesets: [],
      validationErrorsByFile: {
        '/repo/.versionflow/stable/a.md': [{ message: 'Broken' }],
      },
    });

    const result = await runValidate();

    expect(result.problemGroups.map((group) => group.activity)).toEqual([
      'checking release flow packages',
      'validating changeset',
    ]);
    expect(result.problemGroups[0]?.fileAbsolutePath).toBe(
      '/repo/.versionflow/config.json',
    );
    expect(
      result.problemGroups[0]?.problems.map(
        (problem) => problem.location?.value,
      ),
    ).toEqual(['releaseFlows.stable.include.0', 'releaseFlows.next.include.0']);
    expect(mockedReadAndValidateChangesets).toHaveBeenCalledTimes(2);
  });

  test('a failed read is not retried: every request for the packages gets its error', async () => {
    const error = new Error('no name');
    mockedReadWorkspacePackages.mockRejectedValueOnce(error);
    const outcomes: unknown[] = [];
    mockedReadAndValidateChangesets.mockImplementation(
      async (_config, readPackages) => {
        outcomes.push(await readPackages().catch((caught: unknown) => caught));
        return {
          changesets: [],
          validationErrorsByFile: {
            '/repo/.versionflow/stable/a.md': [{ message: 'no name' }],
            '/repo/.versionflow/next/a.md': [{ message: 'no name' }],
          },
        };
      },
    );

    const result = await runValidate();

    expect(mockedReadWorkspacePackages).toHaveBeenCalledOnce();
    expect(outcomes).toEqual([error, error]);
    expect(result.problemGroups).toEqual([
      {
        fileAbsolutePath: '/repo/.versionflow/stable/a.md',
        activity: 'validating changeset',
        problems: [{ message: 'no name' }],
      },
      {
        fileAbsolutePath: '/repo/.versionflow/next/a.md',
        activity: 'validating changeset',
        problems: [{ message: 'no name' }],
      },
    ]);
  });

  test('a failed read rejects the run with its error when nothing else is reported', async () => {
    const error = new Error('no name');
    mockedReadWorkspacePackages.mockRejectedValueOnce(error);
    mockedListChangesetsForFlow.mockResolvedValue([]);

    await expect(runValidate()).rejects.toBe(error);
  });
});
