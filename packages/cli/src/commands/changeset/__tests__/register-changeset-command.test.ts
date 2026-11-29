import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { promptAddChangeset } from '../prompts/prompt-add-changeset.js';
import type * as ConfigModule from '../../../effects/config/index.js';
import type * as DetectChangedPackagesModule from '../../../workflows/detect-changed-packages/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import type { VersionflowConfig } from '@versionflow/config';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import {
  formatConfigLoadFailure,
  hint,
} from '../../../domain/formatting/index.js';
import { registerChangesetCommand } from '../register-changeset-command.js';
import { runRegisteredCommand } from '../../../test-support/run-registered-command.js';

const mocks = vi.hoisted(() => ({
  loadConfig: vi.fn(),
  canPrompt: vi.fn(() => true),
  detect: vi.fn<typeof DetectChangedPackagesModule.detectChangedPackages>(),
  promptAddChangeset: vi.fn<typeof promptAddChangeset>(),
  writeChangesetFiles: vi.fn(),
  confirmMajorBump: vi.fn<() => Promise<boolean>>(),
  confirmChangeset: vi.fn<() => Promise<boolean>>(),
  readWorkspacePackages: vi.fn(),
  loggerInfo: vi.fn(),
  loggerError: vi.fn(),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
  },
};

const PACKAGES_STATE: PackagesState = {
  app: {
    absoluteDirPath: '/repo/app',
    packageJson: { name: 'app', version: '1.0.0' },
    dependents: [],
    dependencies: {},
  },
};

vi.mock('../../../effects/config/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigModule>()),
  loadConfig: mocks.loadConfig,
}));
vi.mock(
  '../../../workflows/detect-changed-packages/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof DetectChangedPackagesModule>()),
    detectChangedPackages: mocks.detect,
  }),
);
vi.mock('../prompts/prompt-add-changeset.js', () => ({
  promptAddChangeset: mocks.promptAddChangeset,
}));
vi.mock('../write-changeset-files.js', () => ({
  writeChangesetFiles: mocks.writeChangesetFiles,
}));
vi.mock('../prompts/prompt-confirm-major-bump.js', () => ({
  promptConfirmMajorBump: mocks.confirmMajorBump,
}));
vi.mock('../prompts/prompt-confirm-changeset.js', () => ({
  promptConfirmChangeset: mocks.confirmChangeset,
}));
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: mocks.loggerInfo, error: mocks.loggerError },
}));
vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: mocks.readWorkspacePackages,
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  canPrompt: mocks.canPrompt,
  exitProcess: mocks.exitProcess,
}));

type PromptedChangeset = Awaited<ReturnType<typeof promptAddChangeset>>;

const PATCH_CHANGESET: PromptedChangeset = {
  changeset: {
    message: 'm',
    packages: ['app'],
    bumpType: 'patch',
    changelogCategoryLabel: 'Fixes',
  },
  askedAnyQuestion: false,
  bumpTypeWasPrompted: false,
};

const MAJOR_CHANGESET: PromptedChangeset = {
  changeset: {
    message: 'm',
    packages: ['app'],
    bumpType: 'major',
    changelogCategoryLabel: 'Breaking',
  },
  askedAnyQuestion: true,
  bumpTypeWasPrompted: true,
};

describe('changeset', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
    mocks.readWorkspacePackages.mockResolvedValue(PACKAGES_STATE);
    mocks.writeChangesetFiles.mockResolvedValue([]);
    mocks.confirmMajorBump.mockResolvedValue(true);
    mocks.confirmChangeset.mockResolvedValue(true);
    mocks.promptAddChangeset.mockResolvedValue(PATCH_CHANGESET);
  });

  test('a config load failure is reported, then exits 1 before anything else', async () => {
    const failure = {
      configAbsolutePath: '/repo/.versionflow/config.json',
      configNotFound: true,
    } as const;
    mocks.loadConfig.mockResolvedValueOnce(failure);

    await expect(
      runRegisteredCommand(registerChangesetCommand, [
        'changeset',
        '--packages',
        'app',
      ]),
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
    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.canPrompt).not.toHaveBeenCalled();
    expect(mocks.promptAddChangeset).not.toHaveBeenCalled();
    expect(mocks.writeChangesetFiles).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('writes the changeset with the config it loaded', async () => {
    await runRegisteredCommand(registerChangesetCommand, [
      'changeset',
      '--packages',
      'app',
    ]);

    expect(mocks.loadConfig.mock.calls).toEqual([[process.cwd()]]);
    expect(mocks.writeChangesetFiles).toHaveBeenCalledExactlyOnceWith(
      CONFIG,
      PATCH_CHANGESET.changeset,
    );
    expect(mocks.writeChangesetFiles.mock.calls[0]?.[0]).toBe(CONFIG);
  });

  test.each([
    { args: ['changeset', '--packages', 'app'], interactive: true },
    {
      args: ['--no-interactive', 'changeset', '--packages', 'app'],
      interactive: false,
    },
    {
      args: ['changeset', '--no-interactive', '--packages', 'app'],
      interactive: false,
    },
  ])(
    '$args passes $interactive to canPrompt',
    async ({ args, interactive }) => {
      await runRegisteredCommand(registerChangesetCommand, args);

      expect(mocks.canPrompt).toHaveBeenCalledExactlyOnceWith(interactive);
    },
  );

  test('without --packages, detects the changed packages and prints the hint before prompting', async () => {
    mocks.detect.mockResolvedValue(undefined);

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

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
      mocks.promptAddChangeset.mock.invocationCallOrder[0] ?? 0,
    );

    expect(mocks.promptAddChangeset).toHaveBeenCalledOnce();
    const [answers, data] = mocks.promptAddChangeset.mock.calls[0] ?? [];
    expect(answers).toEqual({});
    expect(data).toEqual({ config: CONFIG, changedPackages: undefined });
  });

  // Without `--packages` the command itself never reads the workspace: the
  // suggestions read it, through the function they are given, only once git
  // found a repository (inside their never-throwing `try`).
  test('without --packages, hands detection a reader and reads nothing itself', async () => {
    mocks.detect.mockResolvedValue(undefined);

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    const [, readPackages] = mocks.detect.mock.calls[0] ?? [];
    await expect(readPackages?.()).resolves.toBe(PACKAGES_STATE);
    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith(
      process.cwd(),
    );
  });

  test('passes a detection with a base branch on, printing nothing before the prompt', async () => {
    const changedPackages = { packageNames: new Set(['app']), baseRef: 'main' };
    mocks.detect.mockResolvedValue(changedPackages);

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

    const promptOrder =
      mocks.promptAddChangeset.mock.invocationCallOrder[0] ?? 0;
    expect(
      mocks.loggerInfo.mock.invocationCallOrder.filter(
        (order) => order < promptOrder,
      ),
    ).toEqual([]);
    expect(mocks.promptAddChangeset.mock.calls[0]?.[1]).toEqual({
      config: CONFIG,
      changedPackages,
    });
  });

  test('with --packages, detects nothing and prints nothing before prompting', async () => {
    await runRegisteredCommand(registerChangesetCommand, [
      'changeset',
      '--packages',
      'app',
      '--message',
      'm',
      '--bump',
      'patch',
      '--label',
      'Fixes',
    ]);

    expect(mocks.detect).not.toHaveBeenCalled();
    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith(
      process.cwd(),
    );
    const promptOrder =
      mocks.promptAddChangeset.mock.invocationCallOrder[0] ?? 0;
    expect(promptOrder).toBeGreaterThan(0);
    expect(
      mocks.loggerInfo.mock.invocationCallOrder.filter(
        (order) => order < promptOrder,
      ),
    ).toEqual([]);
    expect(mocks.promptAddChangeset.mock.calls[0]?.[1]).toEqual({
      config: CONFIG,
      changedPackages: undefined,
    });
  });

  test('a prompted major bump is confirmed first, then the changeset, then it is written', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });
    mocks.promptAddChangeset.mockResolvedValue(MAJOR_CHANGESET);

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

    expect(mocks.confirmMajorBump).toHaveBeenCalledOnce();
    expect(mocks.confirmChangeset).toHaveBeenCalledOnce();
    expect(mocks.writeChangesetFiles).toHaveBeenCalledExactlyOnceWith(
      CONFIG,
      MAJOR_CHANGESET.changeset,
    );
    const majorOrder = mocks.confirmMajorBump.mock.invocationCallOrder[0] ?? 0;
    const detailsOrder =
      mocks.confirmChangeset.mock.invocationCallOrder[0] ?? 0;
    expect(majorOrder).toBeLessThan(detailsOrder);
    expect(detailsOrder).toBeLessThan(
      mocks.writeChangesetFiles.mock.invocationCallOrder[0] ?? 0,
    );
  });

  test('declining the major bump cancels with exit 0, writing nothing', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });
    mocks.promptAddChangeset.mockResolvedValue(MAJOR_CHANGESET);
    mocks.confirmMajorBump.mockResolvedValue(false);

    await expect(
      runRegisteredCommand(registerChangesetCommand, ['changeset']),
    ).rejects.toThrow('exit-process: 0');

    expect(mocks.loggerInfo.mock.calls).toEqual([
      ['Adding changeset cancelled by user'],
    ]);
    expect(mocks.confirmChangeset).not.toHaveBeenCalled();
    expect(mocks.writeChangesetFiles).not.toHaveBeenCalled();
  });

  test('declining the changeset cancels with exit 0, writing nothing', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });
    mocks.promptAddChangeset.mockResolvedValue({
      ...PATCH_CHANGESET,
      askedAnyQuestion: true,
    });
    mocks.confirmChangeset.mockResolvedValue(false);

    await expect(
      runRegisteredCommand(registerChangesetCommand, ['changeset']),
    ).rejects.toThrow('exit-process: 0');

    expect(mocks.confirmMajorBump).not.toHaveBeenCalled();
    expect(mocks.loggerInfo.mock.calls).toEqual([
      ['Adding changeset cancelled by user'],
    ]);
    expect(mocks.writeChangesetFiles).not.toHaveBeenCalled();
  });

  test('with nothing asked and a patch bump, confirms nothing', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

    expect(mocks.confirmMajorBump).not.toHaveBeenCalled();
    expect(mocks.confirmChangeset).not.toHaveBeenCalled();
    expect(mocks.writeChangesetFiles).toHaveBeenCalledExactlyOnceWith(
      CONFIG,
      PATCH_CHANGESET.changeset,
    );
  });

  test('a major bump given by flag is not confirmed again', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });
    mocks.promptAddChangeset.mockResolvedValue({
      ...MAJOR_CHANGESET,
      bumpTypeWasPrompted: false,
    });

    await runRegisteredCommand(registerChangesetCommand, ['changeset']);

    expect(mocks.confirmMajorBump).not.toHaveBeenCalled();
    expect(mocks.confirmChangeset).toHaveBeenCalledOnce();
  });

  test('exiting a confirmation (Ctrl-C) propagates', async () => {
    mocks.detect.mockResolvedValue({
      packageNames: new Set(),
      baseRef: 'main',
    });
    mocks.promptAddChangeset.mockResolvedValue(MAJOR_CHANGESET);
    mocks.confirmMajorBump.mockRejectedValue(
      Object.assign(new Error('closed'), { name: 'ExitPromptError' }),
    );

    await expect(
      runRegisteredCommand(registerChangesetCommand, ['changeset']),
    ).rejects.toMatchObject({
      name: 'ExitPromptError',
    });
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.writeChangesetFiles).not.toHaveBeenCalled();
  });
});
