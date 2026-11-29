import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import {
  formatConfigLoadFailure,
  formatFatalError,
  formatFatalMessage,
  formatOptionProblems,
  formatPublishPlanSummary,
  hint,
} from '../../../domain/formatting/index.js';
import { runPublishSnapshot } from '../run-publish-snapshot.js';
import { SnapshotRestoreError } from '../../../workflows/snapshot-package-jsons/index.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import type * as ConfigModule from '../../../effects/config/index.js';
import type * as DetectChangedPackagesModule from '../../../workflows/detect-changed-packages/index.js';
import type * as GitModule from '../../../effects/git/index.js';
import type * as PackageManagerModule from '../../../effects/package-manager/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as PublishRunModule from '../../../workflows/publish-run/index.js';
import type * as SnapshotPackageJsonsModule from '../../../workflows/snapshot-package-jsons/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import { expectFatalLine } from '../../../test-support/expect-fatal-line.js';

const mocks = vi.hoisted(() => ({
  loadConfig: vi.fn(),
  canPrompt: vi.fn(() => false),
  readCurrentBranch: vi.fn<typeof GitModule.readCurrentBranch>(() =>
    Promise.resolve({ branch: 'feature' }),
  ),
  packagesState: vi.fn(),
  promptSelect: vi.fn(),
  promptConfirm: vi.fn(),
  adapterPublish: vi.fn(),
  getPublishedPackageInfo: vi.fn(),
  detectPackageManager: vi.fn(),
  detect: vi.fn<typeof DetectChangedPackagesModule.detectChangedPackages>(),
  loggerInfo: vi.fn(),
  loggerError: vi.fn(),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
  executePublishPlan: vi.fn(),
  withSnapshotPackageJsons: vi.fn(
    (_input: unknown, run: (abortSignal: AbortSignal) => Promise<unknown>) =>
      run(new AbortController().signal),
  ),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['a', 'b'] },
  },
};

const PACKAGES_STATE: PackagesState = {
  a: {
    absoluteDirPath: '/repo/a',
    packageJson: { name: 'a', version: '1.0.0' },
    dependents: [],
    dependencies: {},
  },
  b: {
    absoluteDirPath: '/repo/b',
    packageJson: { name: 'b', version: '1.0.0' },
    dependents: [],
    dependencies: {},
  },
};

vi.mock('../../../effects/config/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigModule>()),
  loadConfig: mocks.loadConfig,
}));
vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: mocks.packagesState,
}));
vi.mock('../../../effects/git/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GitModule>()),
  readCurrentBranch: mocks.readCurrentBranch,
}));
vi.mock(
  '../../../workflows/detect-changed-packages/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof DetectChangedPackagesModule>()),
    detectChangedPackages: mocks.detect,
  }),
);
vi.mock('../../../prompts/prompt-select-workspace-packages.js', () => ({
  promptSelectWorkspacePackages: mocks.promptSelect,
}));
vi.mock('../../../prompts/prompt-confirm-publish.js', () => ({
  promptConfirmPublish: mocks.promptConfirm,
}));
vi.mock(
  '../../../effects/package-manager/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof PackageManagerModule>()),
    detectPackageManager: mocks.detectPackageManager,
  }),
);
vi.mock('../../../workflows/publish-run/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PublishRunModule>()),
  executePublishPlan: mocks.executePublishPlan,
}));
vi.mock(
  '../../../workflows/snapshot-package-jsons/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof SnapshotPackageJsonsModule>()),
    withSnapshotPackageJsons: mocks.withSnapshotPackageJsons,
  }),
);
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: mocks.loggerInfo, error: mocks.loggerError },
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  canPrompt: mocks.canPrompt,
  exitProcess: mocks.exitProcess,
}));

const FLAGS = { packages: ['a', 'b'], registry: 'http://localhost:4873' };

describe('runPublishSnapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mocks.canPrompt.mockReturnValue(false);
    mocks.packagesState.mockResolvedValue(PACKAGES_STATE);
    mocks.getPublishedPackageInfo.mockResolvedValue({
      versions: ['1.0.0'],
      distTags: { latest: '1.0.0' },
    });
    mocks.detectPackageManager.mockResolvedValue({
      adapter: {
        publish: mocks.adapterPublish,
        getPublishedPackageInfo: mocks.getPublishedPackageInfo,
      },
    });
    mocks.executePublishPlan.mockResolvedValue({
      published: [],
      failed: [],
      skipped: [],
    });
  });

  test('a config load failure is reported and exits 1 inside the run, before the packages are read', async () => {
    const failure = {
      configAbsolutePath: '/repo/.versionflow/config.json',
      configNotFound: true,
    } as const;
    mocks.loadConfig.mockResolvedValueOnce(failure);

    await expect(
      runPublishSnapshot({ ...FLAGS, dryRun: true }, true),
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
    expect(mocks.packagesState).not.toHaveBeenCalled();
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('a config load that throws rejects the run with that error', async () => {
    const error = new Error('EISDIR');
    mocks.loadConfig.mockRejectedValueOnce(error);

    await expect(
      runPublishSnapshot({ ...FLAGS, dryRun: true }, true),
    ).rejects.toBe(error);

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.packagesState).not.toHaveBeenCalled();
  });

  test('a current-branch problem is reported before planning', async () => {
    mocks.readCurrentBranch.mockResolvedValueOnce({
      problem: { message: 'm' },
    });

    await expect(
      runPublishSnapshot({ ...FLAGS, dryRun: true }, true),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.readCurrentBranch).toHaveBeenCalledWith({
      blockTimeout: false,
    });
    expectFatalLine(mocks, formatFatalError({ message: 'm' }, process.cwd()));
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
    expect(mocks.detectPackageManager).not.toHaveBeenCalled();
  });

  test('a dry run plans the snapshot and publishes nothing', async () => {
    const run = await runPublishSnapshot({ ...FLAGS, dryRun: true }, true);

    expect(run.cancelled).toBe(false);
    expect(run.branch).toBe('feature');
    expect(run.plan.packagesToPublish.map((pkg) => pkg.name)).toEqual([
      'a',
      'b',
    ]);

    for (const pkg of run.plan.packagesToPublish) {
      expect(pkg.version).toMatch(/^0\.0\.0-\d{14}$/);
      expect(pkg.tag).toBe('snapshot');
      expect(pkg.registryUrl).toBe('http://localhost:4873/');
    }

    expect(mocks.getPublishedPackageInfo.mock.calls).toEqual([
      ['a', { url: 'http://localhost:4873/', scope: undefined }],
      ['b', { url: 'http://localhost:4873/', scope: undefined }],
    ]);
    expect(run.plan.neverPublished).toEqual([]);

    expect(mocks.withSnapshotPackageJsons).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
    expect(mocks.adapterPublish).not.toHaveBeenCalled();
  });

  test('--yes executes the plan inside the package.json rewrite with the registry override and its abort signal', async () => {
    const run = await runPublishSnapshot({ ...FLAGS, yes: true }, true);

    expect(mocks.promptConfirm).not.toHaveBeenCalled();
    expect(mocks.withSnapshotPackageJsons).toHaveBeenCalledTimes(1);
    expect(mocks.withSnapshotPackageJsons).toHaveBeenCalledWith(
      expect.objectContaining({
        plan: run.plan,
        snapshotVersion: expect.stringMatching(/^0\.0\.0-\d{14}$/) as unknown,
        registryUrl: 'http://localhost:4873/',
        tag: 'snapshot',
      }),
      expect.any(Function),
    );
    expect(mocks.executePublishPlan).toHaveBeenCalledWith(
      run.plan,
      expect.anything(),
      {
        overrideRegistry: true,
        abortSignal: expect.any(AbortSignal) as unknown,
      },
    );
    expect(run.results).toEqual({ published: [], failed: [], skipped: [] });
  });

  test('an interrupted rewrite logs the unrestored files as an error line, then exits with the signal code', async () => {
    await runPublishSnapshot({ ...FLAGS, yes: true }, true);
    const [input] = mocks.withSnapshotPackageJsons.mock.calls[0] ?? [];
    const { onInterrupted } = input as {
      onInterrupted: (interruption: {
        exitCode: number;
        unrestoredFilePaths: string[];
      }) => void;
    };

    vi.clearAllMocks();
    expect(() => {
      onInterrupted({
        exitCode: 143,
        unrestoredFilePaths: [`${process.cwd()}/packages/a/package.json`],
      });
    }).toThrow('exit-process: 143');

    expect(mocks.loggerError).toHaveBeenCalledOnce();
    expect(stripAnsi(String(mocks.loggerError.mock.calls[0]?.[0]))).toBe(
      'error  Could not restore the following package.json file(s), which may now hold snapshot versions and need manual review: packages/a/package.json.',
    );
    expect(mocks.exitProcess).toHaveBeenCalledExactlyOnceWith(143);
    expect(mocks.loggerError.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.exitProcess.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.loggerInfo).not.toHaveBeenCalled();

    vi.clearAllMocks();
    expect(() => {
      onInterrupted({ exitCode: 130, unrestoredFilePaths: [] });
    }).toThrow('exit-process: 130');

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).toHaveBeenCalledExactlyOnceWith(130);
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('files left rewritten after the publish are the fatal error, with the original error', async () => {
    mocks.withSnapshotPackageJsons.mockRejectedValueOnce(
      new SnapshotRestoreError(
        [
          `${process.cwd()}/packages/a/package.json`,
          `${process.cwd()}/packages/b/package.json`,
        ],
        new Error('boom'),
      ),
    );

    await expect(
      runPublishSnapshot({ ...FLAGS, yes: true }, true),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      'error  Snapshot publish failed: Could not restore the following package.json file(s), which may now hold snapshot versions and need manual review: packages/a/package.json, packages/b/package.json. Original error: boom',
    );
  });

  test('files left rewritten after a publish that did not fail are the fatal error', async () => {
    mocks.withSnapshotPackageJsons.mockRejectedValueOnce(
      new SnapshotRestoreError(
        [`${process.cwd()}/packages/a/package.json`],
        undefined,
      ),
    );

    await expect(
      runPublishSnapshot({ ...FLAGS, yes: true }, true),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      'error  Snapshot publish failed: Could not restore the following package.json file(s), which may now hold snapshot versions and need manual review: packages/a/package.json.',
    );
  });

  test('declining the confirmation cancels without publishing', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.promptConfirm.mockResolvedValue(false);

    const run = await runPublishSnapshot(FLAGS, true);

    expect(run.cancelled).toBe(true);
    expect(mocks.withSnapshotPackageJsons).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
  });

  test('lets exiting the package prompt (Ctrl-C) propagate', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.promptSelect.mockRejectedValue(
      Object.assign(new Error('closed'), { name: 'ExitPromptError' }),
    );

    await expect(
      runPublishSnapshot({ registry: FLAGS.registry, yes: true }, true),
    ).rejects.toMatchObject({ name: 'ExitPromptError' });
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
  });

  test('with no package that can be snapshotted, finishes with nothing to publish', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.packagesState.mockResolvedValueOnce({
      a: {
        absoluteDirPath: '/repo/a',
        packageJson: { name: 'a', version: '1.0.0', private: true },
        dependents: [],
        dependencies: {},
      },
    });

    const run = await runPublishSnapshot(
      {
        registry: FLAGS.registry,
        yes: true,
      },
      true,
    );

    expect(run).toEqual({
      branch: 'feature',
      plan: { packagesToPublish: [], alreadyPublished: [] },
      cancelled: false,
    });
    expect(mocks.detect).not.toHaveBeenCalled();
    expect(mocks.promptSelect).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
  });

  test('reports flag problems as option problems, then exits 1', async () => {
    await expect(runPublishSnapshot({ packages: ['a'] }, true)).rejects.toThrow(
      'exit-process: 1',
    );

    expectFatalLine(
      mocks,
      formatOptionProblems([
        '--yes is required when not running interactively',
        'A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json',
      ]),
    );
    expect(mocks.readCurrentBranch).not.toHaveBeenCalled();
  });

  test('with --no-interactive in a terminal, a missing --yes is reported instead of asked', async () => {
    mocks.canPrompt.mockImplementation(
      (interactiveOption?: boolean) => interactiveOption === true,
    );

    await expect(
      runPublishSnapshot({ packages: ['a'], registry: FLAGS.registry }, false),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(
      mocks,
      formatOptionProblems([
        '--yes is required when not running interactively',
      ]),
    );
    expect(mocks.promptConfirm).not.toHaveBeenCalled();
  });

  test.each([
    { mode: 'a dry run', dryRun: true, yes: false },
    { mode: 'a real run', dryRun: false, yes: true },
  ])(
    'in $mode, a planning problem is the fatal error, before the package manager is detected',
    async ({ dryRun, yes }) => {
      // `a` and `b` depend on each other, so they cannot be ordered.
      mocks.packagesState.mockResolvedValueOnce({
        a: {
          absoluteDirPath: '/repo/a',
          packageJson: { name: 'a', version: '1.0.0' },
          dependencies: { b: [{ versionSpecifier: '1.0.0', type: 'prod' }] },
        },
        b: {
          absoluteDirPath: '/repo/b',
          packageJson: { name: 'b', version: '1.0.0' },
          dependencies: { a: [{ versionSpecifier: '1.0.0', type: 'prod' }] },
        },
      });

      await expect(
        runPublishSnapshot({ ...FLAGS, dryRun, yes }, true),
      ).rejects.toThrow('exit-process: 1');

      expectFatalLine(
        mocks,
        formatFatalMessage(
          'Snapshot publish failed: Circular dependency detected involving package "a" while ordering packages for publishing.',
        ),
      );
      expect(mocks.loggerInfo).not.toHaveBeenCalled();
      expect(mocks.detectPackageManager).not.toHaveBeenCalled();
      expect(mocks.getPublishedPackageInfo).not.toHaveBeenCalled();
      expect(mocks.promptConfirm).not.toHaveBeenCalled();
      expect(mocks.withSnapshotPackageJsons).not.toHaveBeenCalled();
      expect(mocks.executePublishPlan).not.toHaveBeenCalled();
    },
  );

  test('a package-manager problem is reported after planning, before publishing', async () => {
    mocks.detectPackageManager.mockResolvedValueOnce({
      problem: { message: 'p' },
    });

    await expect(
      runPublishSnapshot({ ...FLAGS, yes: true }, true),
    ).rejects.toThrow('exit-process: 1');

    expectFatalLine(mocks, formatFatalError({ message: 'p' }, process.cwd()));
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
    expect(mocks.getPublishedPackageInfo).not.toHaveBeenCalled();
    expect(mocks.withSnapshotPackageJsons).not.toHaveBeenCalled();
    expect(mocks.executePublishPlan).not.toHaveBeenCalled();
  });

  test('a package-manager notice is printed first, before the plan summary', async () => {
    mocks.detectPackageManager.mockResolvedValueOnce({
      adapter: {
        publish: mocks.adapterPublish,
        getPublishedPackageInfo: mocks.getPublishedPackageInfo,
      },
      notice: 'n',
    });

    const run = await runPublishSnapshot({ ...FLAGS, dryRun: true }, true);

    const info = mocks.loggerInfo;
    expect(info.mock.calls[0]).toEqual(['n']);
    expect(info.mock.calls[1]).toEqual([formatPublishPlanSummary(run.plan)]);
  });

  test('without a package-manager notice, nothing undefined is printed', async () => {
    await runPublishSnapshot({ ...FLAGS, dryRun: true }, true);

    expect(mocks.loggerInfo).toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalledWith(undefined);
  });

  test('detects the changed packages, prints the hint, then asks for packages', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.detect.mockResolvedValue(undefined);
    mocks.promptSelect.mockResolvedValue(['a']);

    await runPublishSnapshot({ registry: FLAGS.registry, dryRun: true }, true);

    expect(mocks.detect).toHaveBeenCalledExactlyOnceWith(
      CONFIG,
      expect.any(Function),
    );
    expect(mocks.loggerInfo.mock.calls[0]).toEqual([
      hint(
        'Could not work out which packages this branch changed, so every package is listed.',
      ),
    ]);
    const hintOrder = mocks.loggerInfo.mock.invocationCallOrder[0] ?? 0;
    expect(mocks.detect.mock.invocationCallOrder[0]).toBeLessThan(hintOrder);
    expect(hintOrder).toBeLessThan(
      mocks.promptSelect.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.promptSelect).toHaveBeenCalledExactlyOnceWith({
      message: 'Select packages to publish as a snapshot',
      config: CONFIG,
      changedPackages: undefined,
      isSelectable: expect.any(Function) as unknown,
    });
  });

  test('a detection with a base branch prints no hint before the prompt', async () => {
    mocks.canPrompt.mockReturnValue(true);
    const changedPackages = {
      packageNames: new Set<string>(),
      baseRef: 'main',
    };
    mocks.detect.mockResolvedValue(changedPackages);
    mocks.promptSelect.mockResolvedValue(['a']);

    await runPublishSnapshot({ registry: FLAGS.registry, dryRun: true }, true);

    const promptOrder = mocks.promptSelect.mock.invocationCallOrder[0] ?? 0;
    expect(
      mocks.loggerInfo.mock.invocationCallOrder.filter(
        (order) => order < promptOrder,
      ),
    ).toEqual([]);
    expect(mocks.promptSelect).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ changedPackages }),
    );
  });

  test('--packages skips the detection', async () => {
    mocks.canPrompt.mockReturnValue(true);

    await runPublishSnapshot({ ...FLAGS, dryRun: true }, true);

    expect(mocks.detect).not.toHaveBeenCalled();
    expect(mocks.promptSelect).not.toHaveBeenCalled();
  });

  test('gives the detection the packages it already read, reading the workspace once', async () => {
    mocks.canPrompt.mockReturnValue(true);
    mocks.detect.mockResolvedValue(undefined);
    mocks.promptSelect.mockResolvedValue(['a']);

    await runPublishSnapshot({ registry: FLAGS.registry, dryRun: true }, true);

    const [, readPackages] = mocks.detect.mock.calls[0] as [
      unknown,
      () => Promise<unknown>,
    ];
    await expect(readPackages()).resolves.toEqual(PACKAGES_STATE);
    expect(mocks.packagesState).toHaveBeenCalledExactlyOnceWith(process.cwd());
  });
});
