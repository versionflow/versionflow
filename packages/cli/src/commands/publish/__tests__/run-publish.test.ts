import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  formatConfigLoadFailure,
  formatFatalError,
  formatGitTagResults,
  formatOptionProblems,
  formatProblemGroup,
  formatPublishPlanSummary,
  formatPublishResults,
} from '../../../domain/formatting/index.js';
import type { GitTagResult } from '../../../shared/types/git-tags.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type {
  PublishPlan,
  PublishResults,
} from '../../../shared/types/publish.js';
import type { VersionflowConfig } from '@versionflow/config';
import { runPublish } from '../run-publish.js';
import { RegistryQueryError } from '../../../effects/package-manager/index.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import {
  validateBranchForFlows,
  validateFlowPackagesExist,
  validateFlowsList,
} from '../../../domain/flows/index.js';
import type * as ConfigModule from '../../../effects/config/index.js';
import type * as GitModule from '../../../effects/git/index.js';
import type * as PackageManagerModule from '../../../effects/package-manager/index.js';
import type * as PreparePublishPlanModule from '../../../workflows/prepare-publish-plan/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as PublishRunModule from '../../../workflows/publish-run/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import { expectFatalLine } from '../../../test-support/expect-fatal-line.js';

const mocks = vi.hoisted(() => ({
  loadConfig: vi.fn(),
  canPrompt: vi.fn(() => false),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
  readCurrentBranch: vi.fn<typeof GitModule.readCurrentBranch>(() =>
    Promise.resolve({ branch: 'main' }),
  ),
  detectPackageManager: vi.fn(),
  readWorkspacePackages: vi.fn(),
  loggerInfo: vi.fn(),
  loggerError: vi.fn(),
  preparePublishPlan:
    vi.fn<typeof PreparePublishPlanModule.preparePublishPlan>(),
  promptConfirm: vi.fn(),
  executePublishPlan: vi.fn(),
  tagPublishRun: vi.fn<typeof PublishRunModule.tagPublishRun>(),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['a'] },
  },
};

// Holds every package `config` includes, so the flow-packages check passes.
const PACKAGES_STATE: PackagesState = {
  a: {
    packageJson: { name: 'a', version: '1.1.0' },
    dependencies: {},
    absoluteDirPath: '/repo/a',
  },
};

const PLAN: PublishPlan = {
  packagesToPublish: [
    {
      flow: 'main',
      name: 'a',
      absoluteDirPath: '/repo/a',
      version: '1.1.0',
      tag: 'latest',
      registryUrl: 'http://localhost:4873/',
    },
  ],
  alreadyPublished: [],
};

vi.mock('../../../effects/config/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigModule>()),
  loadConfig: mocks.loadConfig,
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  canPrompt: mocks.canPrompt,
  exitProcess: mocks.exitProcess,
}));
vi.mock('../../../effects/git/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  readCurrentBranch: mocks.readCurrentBranch,
}));
vi.mock(
  '../../../effects/package-manager/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof PackageManagerModule>()),
    detectPackageManager: mocks.detectPackageManager,
  }),
);
vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: mocks.readWorkspacePackages,
}));
vi.mock(
  '../../../workflows/prepare-publish-plan/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof PreparePublishPlanModule>()),
    preparePublishPlan: mocks.preparePublishPlan,
  }),
);
vi.mock('../../../prompts/prompt-confirm-publish.js', () => ({
  promptConfirmPublish: mocks.promptConfirm,
}));
vi.mock('../../../workflows/publish-run/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PublishRunModule>()),
  executePublishPlan: mocks.executePublishPlan,
  tagPublishRun: mocks.tagPublishRun,
}));
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: mocks.loggerInfo, error: mocks.loggerError },
}));

const PENDING: GitTagResult = {
  name: 'a@1.1.0',
  package: 'a',
  flow: 'main',
  version: '1.1.0',
  commit: 'abc',
  outcome: 'pending',
};
const CREATED: GitTagResult = { ...PENDING, outcome: 'created' };
const FAILED: GitTagResult = {
  ...PENDING,
  name: 'b@2.0.0',
  package: 'b',
  version: '2.0.0',
  outcome: 'failed',
  error: 'boom',
};

describe('runPublish', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mocks.canPrompt.mockReturnValue(false);
    mocks.detectPackageManager.mockResolvedValue({ adapter: {} });
    mocks.readWorkspacePackages.mockResolvedValue(PACKAGES_STATE);
    mocks.preparePublishPlan.mockResolvedValue({ plan: PLAN });
    mocks.executePublishPlan.mockResolvedValue({
      published: [],
      failed: [],
      skipped: [],
    });
    mocks.tagPublishRun.mockResolvedValue([]);
  });

  test('a config load failure is reported and exits 1 inside the run, before anything else', async () => {
    const failure = {
      configAbsolutePath: '/repo/.versionflow/config.json',
      configNotFound: true,
    } as const;
    mocks.loadConfig.mockResolvedValueOnce(failure);

    await expect(
      runPublish({ dryRun: false, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loadConfig.mock.calls).toEqual([[process.cwd()]]);
    expect(mocks.loggerError.mock.calls).toEqual(
      formatConfigLoadFailure(failure, process.cwd()).map((message) => [
        message,
      ]),
    );
    expect(mocks.exitProcess.mock.calls).toEqual([[1]]);
    const lastErrorOrder = mocks.loggerError.mock.invocationCallOrder.at(-1);
    const [exitOrder] = mocks.exitProcess.mock.invocationCallOrder;
    expect(exitOrder).toBeGreaterThan(lastErrorOrder ?? Infinity);
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.detectPackageManager).not.toHaveBeenCalled();
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('a config load that throws rejects the run with that error', async () => {
    const error = new Error('EISDIR');
    mocks.loadConfig.mockRejectedValueOnce(error);

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toBe(error);

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
  });

  test('plans with the config it loaded', async () => {
    await runPublish({ dryRun: true, yes: false, interactive: true });

    expect(mocks.loadConfig.mock.calls).toEqual([[process.cwd()]]);
    expect(mocks.preparePublishPlan).toHaveBeenCalledExactlyOnceWith(
      CONFIG,
      PACKAGES_STATE,
      ['main'],
      'main',
      {},
    );
  });

  test('without a terminal, a missing --yes is reported before any planning', async () => {
    await expect(
      runPublish({ dryRun: false, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      formatOptionProblems([
        '--yes is required when not running interactively',
      ]),
    );
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
    expect(mocks.promptConfirm).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
  });

  test('a current-branch problem is reported before planning', async () => {
    mocks.readCurrentBranch.mockResolvedValueOnce({
      problem: { message: 'm' },
    });

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.readCurrentBranch).toHaveBeenCalledWith({
      blockTimeout: false,
    });
    expectFatalLine(mocks, formatFatalError({ message: 'm' }, process.cwd()));
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
  });

  test('an unknown flow is reported before the branch is read', async () => {
    // The real validator's problem: the bytes the CLI prints come from it.
    const problem = validateFlowsList(['nope'], CONFIG) ?? { message: '' };
    expect(problem.message).toMatch(/^Invalid flows option/);

    await expect(
      runPublish({
        flows: ['nope'],
        dryRun: true,
        yes: true,
        interactive: true,
      }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(mocks, formatFatalError(problem, process.cwd()));
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
  });

  test('a wrong branch is reported before the package manager is detected', async () => {
    mocks.readCurrentBranch.mockResolvedValueOnce({ branch: 'feature' });

    const problem = validateBranchForFlows(
      'feature',
      ['main'],
      CONFIG,
      'publish',
    ) ?? { message: '' };
    expect(problem.message).toMatch(/^Cannot run/);

    await expect(
      runPublish({ dryRun: true, yes: true, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(mocks, formatFatalError(problem, process.cwd()));
    expect(mocks.detectPackageManager).not.toHaveBeenCalled();
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
  });

  test('without a terminal, a dry run needs no --yes', async () => {
    const run = await runPublish({
      dryRun: true,
      yes: false,
      interactive: true,
    });

    expect(run).toEqual({
      branch: 'main',
      plan: PLAN,
      cancelled: false,
      gitTags: [],
    });
    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
    expect(mocks.tagPublishRun).toHaveBeenCalledWith(
      expect.objectContaining({ dryRun: true, results: undefined }),
    );
  });

  test('without a terminal, --yes publishes without prompting', async () => {
    const run = await runPublish({
      dryRun: false,
      yes: true,
      interactive: true,
    });

    expect(mocks.promptConfirm).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).toHaveBeenCalledWith(
      PLAN,
      expect.anything(),
    );
    expect(run.results).toEqual({ published: [], failed: [], skipped: [] });
  });

  test('with --no-interactive in a terminal, a missing --yes is reported instead of asked', async () => {
    mocks.canPrompt.mockImplementation(
      (interactiveOption?: boolean) => interactiveOption === true,
    );

    await expect(
      runPublish({ dryRun: false, yes: false, interactive: false }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      formatOptionProblems([
        '--yes is required when not running interactively',
      ]),
    );
    expect(mocks.promptConfirm).not.toHaveBeenCalled();
  });

  test('in a terminal, a missing --yes asks for confirmation', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.promptConfirm.mockResolvedValue(true);

    await runPublish({ dryRun: false, yes: false, interactive: true });

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.promptConfirm).toHaveBeenCalledTimes(1);
    expect(mocks.executePublishPlan).toHaveBeenCalledTimes(1);
  });

  test('in a terminal, declining the confirmation cancels without publishing', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.promptConfirm.mockResolvedValue(false);

    const run = await runPublish({
      dryRun: false,
      yes: false,
      interactive: true,
    });

    expect(run.cancelled).toBe(true);
    expect(run.gitTags).toEqual([]);
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
    expect(mocks.tagPublishRun).not.toHaveBeenCalled();
  });

  test('tags after publishing, with the publish results', async () => {
    const results = {
      published: [{ flow: 'main', name: 'a', version: '1.1.0', tag: 'latest' }],
      failed: [],
      skipped: [],
    };
    const gitTags: GitTagResult[] = [
      {
        name: 'a@1.1.0',
        package: 'a',
        flow: 'main',
        version: '1.1.0',
        commit: 'abc',
        outcome: 'created',
      },
    ];
    mocks.executePublishPlan.mockResolvedValue(results);
    mocks.tagPublishRun.mockResolvedValue(gitTags);

    const run = await runPublish({
      dryRun: false,
      yes: true,
      interactive: true,
    });

    expect(mocks.tagPublishRun).toHaveBeenCalledWith(
      expect.objectContaining({
        plan: PLAN,
        results,
        dryRun: false,
        flows: ['main'],
      }),
    );
    expect(mocks.executePublishPlan.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.tagPublishRun.mock.invocationCallOrder[0] ?? 0,
    );
    expect(run.gitTags).toEqual(gitTags);
  });

  test('with nothing to publish, still tags what is already published', async () => {
    const emptyPlan: PublishPlan = {
      packagesToPublish: [],
      alreadyPublished: [{ flow: 'main', name: 'a', version: '1.0.0' }],
    };
    mocks.preparePublishPlan.mockResolvedValue({ plan: emptyPlan });

    await runPublish({ dryRun: false, yes: true, interactive: true });

    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
    expect(mocks.tagPublishRun).toHaveBeenCalledWith(
      expect.objectContaining({
        plan: emptyPlan,
        results: undefined,
        dryRun: false,
      }),
    );
  });

  test('a package-manager problem is reported before planning', async () => {
    mocks.detectPackageManager.mockResolvedValueOnce({
      problem: { message: 'p' },
    });

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(mocks, formatFatalError({ message: 'p' }, process.cwd()));
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
  });

  test.each([
    { mode: 'a dry run', dryRun: true, yes: false },
    { mode: 'a real run', dryRun: false, yes: true },
  ])(
    'in $mode, a planning problem is the fatal error and nothing after planning runs',
    async ({ dryRun, yes }) => {
      mocks.detectPackageManager.mockResolvedValueOnce({
        adapter: {},
        notice: 'n',
      });
      mocks.preparePublishPlan.mockResolvedValueOnce({
        problem: { kind: 'dependency-cycle', packageName: 'a' },
      });

      await expect(
        runPublish({ dryRun, yes, interactive: true }),
      ).rejects.toThrow('exit-process: 1');

      expectFatalLine(
        mocks,
        'error  Publish failed: Circular dependency detected involving package "a" while ordering packages for publishing.',
      );
      expect(mocks.loggerInfo.mock.calls).toEqual([['n']]);
      expect(mocks.promptConfirm).not.toHaveBeenCalled();
      expect(mocks.executePublishPlan).not.toHaveBeenCalled();
      expect(mocks.tagPublishRun).not.toHaveBeenCalled();
    },
  );

  test('a failed registry query is the fatal error, naming the package', async () => {
    mocks.preparePublishPlan.mockRejectedValueOnce(
      new RegistryQueryError('a', 'npm exited with code 1'),
    );

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      'error  Publish failed: Failed to query published versions for "a": npm exited with code 1',
    );
    expect(mocks.tagPublishRun).not.toHaveBeenCalled();
  });

  test('any other planning rejection rejects the run with that error, unreported', async () => {
    const error = new Error('registry down');
    mocks.preparePublishPlan.mockRejectedValueOnce(error);

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toBe(error);

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.tagPublishRun).not.toHaveBeenCalled();
  });

  test('a package-manager notice is printed first, before planning', async () => {
    mocks.detectPackageManager.mockResolvedValueOnce({
      adapter: {},
      notice: 'n',
    });

    await runPublish({ dryRun: true, yes: false, interactive: true });

    const info = mocks.loggerInfo;
    expect(info.mock.calls[0]).toEqual(['n']);
    expect(info.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.preparePublishPlan.mock.invocationCallOrder[0] ?? 0,
    );
    expect(info.mock.calls[1]).toEqual([formatPublishPlanSummary(PLAN)]);
  });

  test('without a package-manager notice, nothing undefined is printed', async () => {
    await runPublish({ dryRun: true, yes: false, interactive: true });

    expect(mocks.loggerInfo).toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalledWith(undefined);
  });

  describe('reports the git tags', () => {
    const emptyPlan: PublishPlan = {
      packagesToPublish: [],
      alreadyPublished: [{ flow: 'main', name: 'a', version: '1.1.0' }],
    };

    test('with nothing to publish, after the nothing-to-publish line', async () => {
      mocks.preparePublishPlan.mockResolvedValue({ plan: emptyPlan });
      mocks.tagPublishRun.mockResolvedValue([CREATED]);

      await runPublish({ dryRun: false, yes: true, interactive: true });
      // Tagged with the same dry-run flag the logged lines reflect.
      expect(mocks.tagPublishRun).toHaveBeenCalledWith(
        expect.objectContaining({ dryRun: false }),
      );

      const calls = mocks.loggerInfo.mock.calls;
      expect(calls.at(-2)).toEqual([
        'Nothing to publish — all package versions are already published.',
      ]);
      expect(calls.at(-1)).toEqual([
        formatGitTagResults([CREATED], { dryRun: false }),
      ]);
      expect(mocks.loggerInfo.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
        mocks.tagPublishRun.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mocks.loggerError).not.toHaveBeenCalled();
    });

    test('with nothing to publish in a dry run, as pending', async () => {
      mocks.preparePublishPlan.mockResolvedValue({ plan: emptyPlan });
      mocks.tagPublishRun.mockResolvedValue([PENDING]);

      await runPublish({ dryRun: true, yes: true, interactive: true });
      // Tagged with the same dry-run flag the logged lines reflect.
      expect(mocks.tagPublishRun).toHaveBeenCalledWith(
        expect.objectContaining({ dryRun: true }),
      );

      expect(mocks.loggerInfo.mock.calls.at(-1)).toEqual([
        formatGitTagResults([PENDING], { dryRun: true }),
      ]);
      expect(mocks.loggerError).not.toHaveBeenCalled();
    });

    test('in a dry run, after the dry-run line', async () => {
      mocks.tagPublishRun.mockResolvedValue([PENDING]);

      await runPublish({ dryRun: true, yes: false, interactive: true });
      // Tagged with the same dry-run flag the logged lines reflect.
      expect(mocks.tagPublishRun).toHaveBeenCalledWith(
        expect.objectContaining({ dryRun: true }),
      );

      const calls = mocks.loggerInfo.mock.calls;
      expect(calls.at(-2)).toEqual(['Dry run: no packages were published.']);
      expect(calls.at(-1)).toEqual([
        formatGitTagResults([PENDING], { dryRun: true }),
      ]);
      expect(mocks.loggerInfo.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
        mocks.tagPublishRun.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mocks.loggerError).not.toHaveBeenCalled();
    });

    test('after publishing, the results, then the tags, then the failed-tag error', async () => {
      const results: PublishResults = {
        published: [
          { flow: 'main', name: 'a', version: '1.1.0', tag: 'latest' },
        ],
        failed: [],
        skipped: [],
      };
      mocks.executePublishPlan.mockResolvedValue(results);
      mocks.tagPublishRun.mockResolvedValue([CREATED, FAILED]);

      await runPublish({ dryRun: false, yes: true, interactive: true });
      // Tagged with the same dry-run flag the logged lines reflect.
      expect(mocks.tagPublishRun).toHaveBeenCalledWith(
        expect.objectContaining({ dryRun: false }),
      );

      const info = mocks.loggerInfo.mock;
      expect(info.calls.at(-2)).toEqual([formatPublishResults(results)]);
      expect(info.calls.at(-1)).toEqual([
        formatGitTagResults([CREATED, FAILED], { dryRun: false }),
      ]);
      expect(info.invocationCallOrder.at(-2)).toBeLessThan(
        mocks.tagPublishRun.mock.invocationCallOrder[0] ?? 0,
      );
      expect(info.invocationCallOrder.at(-1)).toBeGreaterThan(
        mocks.tagPublishRun.mock.invocationCallOrder[0] ?? Infinity,
      );
      expect(mocks.loggerError).toHaveBeenCalledOnce();
      expect(stripAnsi(String(mocks.loggerError.mock.calls[0]?.[0]))).toBe(
        'error  1 git tag(s) could not be created. The packages are published; run "versionflow publish" again to create the missing tags.',
      );
      expect(mocks.loggerError.mock.invocationCallOrder[0]).toBeGreaterThan(
        info.invocationCallOrder.at(-1) ?? Infinity,
      );
    });

    test('with no tags, prints nothing for them', async () => {
      // Non-empty results, so that the publish results themselves never
      // print an empty string.
      mocks.executePublishPlan.mockResolvedValue({
        published: [
          { flow: 'main', name: 'a', version: '1.1.0', tag: 'latest' },
        ],
        failed: [],
        skipped: [],
      });
      mocks.tagPublishRun.mockResolvedValue([]);

      await runPublish({ dryRun: false, yes: true, interactive: true });
      await runPublish({ dryRun: true, yes: true, interactive: true });

      expect(mocks.loggerInfo).not.toHaveBeenCalledWith('');
      expect(mocks.loggerError).not.toHaveBeenCalled();
    });
  });
});

// The run reads the workspace once, right before planning, inside the run (so
// a failure is `Publish failed:`), and hands that same object to tagging.
describe('runPublish, workspace packages', () => {
  const emptyPlan: PublishPlan = {
    packagesToPublish: [],
    alreadyPublished: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mocks.canPrompt.mockReturnValue(false);
    mocks.detectPackageManager.mockResolvedValue({
      adapter: {},
      notice: 'notice',
    });
    mocks.readWorkspacePackages.mockResolvedValue(PACKAGES_STATE);
    mocks.preparePublishPlan.mockResolvedValue({ plan: PLAN });
    mocks.executePublishPlan.mockResolvedValue({
      published: [],
      failed: [],
      skipped: [],
    });
    mocks.tagPublishRun.mockResolvedValue([]);
  });

  test('reads the packages of the workspace root once', async () => {
    await runPublish({ dryRun: true, yes: false, interactive: true });

    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith(
      process.cwd(),
    );
  });

  // After publishing, with nothing to publish, and in a dry run.
  test('plans and tags with the packages it read', async () => {
    await runPublish({ dryRun: false, yes: true, interactive: true });
    mocks.preparePublishPlan.mockResolvedValue({ plan: emptyPlan });
    await runPublish({ dryRun: false, yes: true, interactive: true });
    mocks.preparePublishPlan.mockResolvedValue({ plan: PLAN });
    await runPublish({ dryRun: true, yes: false, interactive: true });

    expect(mocks.preparePublishPlan.mock.calls).toEqual([
      [CONFIG, PACKAGES_STATE, ['main'], 'main', {}],
      [CONFIG, PACKAGES_STATE, ['main'], 'main', {}],
      [CONFIG, PACKAGES_STATE, ['main'], 'main', {}],
    ]);
    expect(mocks.tagPublishRun.mock.calls).toEqual([
      [expect.objectContaining({ packagesState: PACKAGES_STATE })],
      [expect.objectContaining({ packagesState: PACKAGES_STATE })],
      [expect.objectContaining({ packagesState: PACKAGES_STATE })],
    ]);
  });

  test('a failed read rejects the run with that error, before planning', async () => {
    const error = new Error('no name');
    mocks.readWorkspacePackages.mockRejectedValueOnce(error);

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toBe(error);

    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
  });

  test('a package missing from the workspace is a config problem group, reported before planning', async () => {
    mocks.readWorkspacePackages.mockResolvedValueOnce({});

    await expect(
      runPublish({ dryRun: true, yes: false, interactive: true }),
    ).rejects.toThrow('exit-process: 1');

    const group = validateFlowPackagesExist(
      ['main'],
      CONFIG,
      {},
      process.cwd(),
    );
    if (group === undefined) throw new Error('expected a problem group');
    expectFatalLine(mocks, formatProblemGroup(group, process.cwd()));
    expect(mocks.preparePublishPlan).not.toHaveBeenCalled();
    expect(mocks.tagPublishRun).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).toHaveBeenCalledExactlyOnceWith('notice');
  });
});
