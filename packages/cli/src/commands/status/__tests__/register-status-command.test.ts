import type { ValidationProblemGroup } from '../../../shared/types/validation-problem-group.js';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { NOTHING_TO_RELEASE_MESSAGE } from '../../../shared/constants/nothing-to-release-message.js';
import { registerStatusCommand } from '../register-status-command.js';
import type * as ConfigModule from '../../../effects/config/index.js';
import type * as CurrentBranchReleasePlanModule from '../../../workflows/current-branch-release-plan/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import {
  formatConfigLoadFailure,
  formatFatalError,
  formatOptionProblems,
  formatProblemGroup,
} from '../../../domain/formatting/index.js';
import { runRegisteredCommand } from '../../../test-support/run-registered-command.js';

const mocks = vi.hoisted(() => ({
  loadConfig: vi.fn(),
  prepareReleasePlanForCurrentBranch: vi.fn(),
  loggerInfo: vi.fn(),
  loggerError: vi.fn(),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['a'] },
  },
};

vi.mock(
  '../../../workflows/current-branch-release-plan/index.js',
  async (importOriginal) => ({
    ...(await importOriginal<typeof CurrentBranchReleasePlanModule>()),
    prepareReleasePlanForCurrentBranch:
      mocks.prepareReleasePlanForCurrentBranch,
  }),
);
vi.mock('../../../effects/config/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigModule>()),
  loadConfig: mocks.loadConfig,
}));
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: mocks.loggerInfo, error: mocks.loggerError },
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  exitProcess: mocks.exitProcess,
}));

describe('status', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadConfig.mockResolvedValue({ config: CONFIG, flowStates: {} });
  });

  test('a config load failure is reported, then exits 1 before planning', async () => {
    const failure = {
      configAbsolutePath: '/ws/.versionflow/config.json',
      configNotFound: true,
    } as const;
    mocks.loadConfig.mockResolvedValueOnce(failure);

    await expect(
      runRegisteredCommand(registerStatusCommand, ['status']),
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
    expect(mocks.prepareReleasePlanForCurrentBranch).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('an empty --branch is reported before config is loaded', async () => {
    await expect(
      runRegisteredCommand(registerStatusCommand, ['status', '--branch', '']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerError.mock.calls).toEqual([
      [formatOptionProblems(['--branch must not be empty'])],
    ]);
    expect(mocks.loadConfig).not.toHaveBeenCalled();
    expect(mocks.prepareReleasePlanForCurrentBranch).not.toHaveBeenCalled();
  });

  test('reports every problem group in order, then exits 1', async () => {
    const g1: ValidationProblemGroup = {
      fileAbsolutePath: '/ws/.versionflow/config.json',
      activity: 'checking linked package versions',
      problems: [{ message: 'drift' }],
    };
    const g2: ValidationProblemGroup = {
      fileAbsolutePath: '/ws/.versionflow/main/a.md',
      activity: 'validating changeset',
      problems: [{ message: 'bad' }, { message: 'worse' }],
    };
    mocks.prepareReleasePlanForCurrentBranch.mockResolvedValueOnce({
      problemGroups: [g1, g2],
    });

    await expect(
      runRegisteredCommand(registerStatusCommand, ['status']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerError.mock.calls).toEqual([
      [formatProblemGroup(g1, process.cwd())],
      [formatProblemGroup(g2, process.cwd())],
    ]);
    expect(mocks.exitProcess).toHaveBeenCalledOnce();
    expect(mocks.exitProcess).toHaveBeenCalledWith(1);
    const [, secondErrorOrder] = mocks.loggerError.mock.invocationCallOrder;
    const [exitOrder] = mocks.exitProcess.mock.invocationCallOrder;
    expect(exitOrder).toBeGreaterThan(secondErrorOrder ?? Infinity);
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('plans with the loaded config, reports a planning problem and prints nothing', async () => {
    mocks.prepareReleasePlanForCurrentBranch.mockResolvedValueOnce({
      problem: { message: 'm' },
    });

    await expect(
      runRegisteredCommand(registerStatusCommand, ['status']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.prepareReleasePlanForCurrentBranch).toHaveBeenCalledWith(
      CONFIG,
      {},
      undefined,
      'status',
      undefined,
    );

    expect(mocks.loggerError).toHaveBeenCalledOnce();
    expect(mocks.loggerError).toHaveBeenCalledWith(
      formatFatalError({ message: 'm' }, process.cwd()),
    );
    expect(mocks.exitProcess).toHaveBeenCalledOnce();
    expect(mocks.exitProcess).toHaveBeenCalledWith(1);
    expect(mocks.loggerError.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.exitProcess.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('says there is nothing to release when the plan is empty', async () => {
    mocks.prepareReleasePlanForCurrentBranch.mockResolvedValueOnce({
      flows: ['main'],
      currentBranch: 'main',
      releasePlan: {
        packagesToRelease: {},
        versionSpecifiersToUpdate: {},
        changesetPathsToRemove: [],
        updatedFlowStates: {},
      },
      changesetsReleasePlan: {
        main: { releaseStage: 'stable', changesets: [] },
      },
      packageBumps: {},
    });

    await runRegisteredCommand(registerStatusCommand, ['status']);

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
    expect(mocks.loggerInfo).toHaveBeenCalledWith(NOTHING_TO_RELEASE_MESSAGE);
  });
});
