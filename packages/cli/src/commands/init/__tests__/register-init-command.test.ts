import { beforeEach, describe, expect, test, vi } from 'vitest';

import { registerInitCommand } from '../register-init-command.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import type * as FsModule from '../../../effects/fs/index.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import type * as WorkspaceModule from '../../../effects/workspace/index.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { runRegisteredCommand } from '../../../test-support/run-registered-command.js';

const mocks = vi.hoisted(() => ({
  canPrompt: vi.fn(() => false),
  fileExists: vi.fn(() => Promise.resolve(false)),
  getWorkspaceRoot: vi.fn(() => '/ws'),
  loggerError: vi.fn(),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
  readWorkspacePackages: vi.fn(),
  promptConfig: vi.fn(),
  startNewConfigPrompt: vi.fn(),
  writeConfigFile: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../../effects/fs/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof FsModule>()),
  fileExists: mocks.fileExists,
}));
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: vi.fn(), error: mocks.loggerError },
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  canPrompt: mocks.canPrompt,
  exitProcess: mocks.exitProcess,
  getWorkspaceRoot: mocks.getWorkspaceRoot,
}));

vi.mock('../../../effects/workspace/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceModule>()),
  readWorkspacePackages: mocks.readWorkspacePackages,
}));
vi.mock('../prompts/prompt-config.js', () => ({
  promptConfig: mocks.promptConfig,
}));
vi.mock('../prompts/utils/start-new-config-prompt.js', () => ({
  startNewConfigPrompt: mocks.startNewConfigPrompt,
}));
vi.mock('../write-config-file.js', () => ({
  writeConfigFile: mocks.writeConfigFile,
}));

const PACKAGES_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    dependencies: {},
    absoluteDirPath: '/ws/packages/app',
  },
};

describe('init', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each([
    { args: ['init'], interactive: true },
    { args: ['--no-interactive', 'init'], interactive: false },
    { args: ['init', '--no-interactive'], interactive: false },
  ])(
    '$args passes $interactive to canPrompt',
    async ({ args, interactive }) => {
      await expect(
        runRegisteredCommand(registerInitCommand, args),
      ).rejects.toThrow('exit-process: 1');

      expect(mocks.canPrompt).toHaveBeenCalledExactlyOnceWith(interactive);
    },
  );
});

describe('init, workspace packages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readWorkspacePackages.mockReset();
    mocks.promptConfig.mockReset();
  });

  test('interactively, starts the first screen, then reads, then prompts with what it read', async () => {
    const config = { releaseFlows: {} };
    mocks.canPrompt.mockReturnValueOnce(true);
    mocks.readWorkspacePackages.mockResolvedValueOnce(PACKAGES_STATE);
    mocks.promptConfig.mockResolvedValueOnce(config);

    await runRegisteredCommand(registerInitCommand, ['init']);

    expect(mocks.startNewConfigPrompt).toHaveBeenCalledOnce();
    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith('/ws');
    expect(mocks.promptConfig).toHaveBeenCalledOnce();
    expect(mocks.promptConfig.mock.calls[0]?.[0]).toBe(PACKAGES_STATE);
    expect(mocks.writeConfigFile).toHaveBeenCalledExactlyOnceWith(config);

    const start = mocks.startNewConfigPrompt.mock.invocationCallOrder[0] ?? 0;
    const read = mocks.readWorkspacePackages.mock.invocationCallOrder[0] ?? 0;
    const prompt = mocks.promptConfig.mock.invocationCallOrder[0] ?? 0;
    const write = mocks.writeConfigFile.mock.invocationCallOrder[0] ?? 0;

    expect(start).toBeLessThan(read);
    expect(read).toBeLessThan(prompt);
    expect(prompt).toBeLessThan(write);
  });

  test('interactively, a failed read rejects after the first screen and prompts nothing', async () => {
    const error = new Error('missing name');
    mocks.canPrompt.mockReturnValueOnce(true);
    mocks.readWorkspacePackages.mockRejectedValueOnce(error);

    await expect(
      runRegisteredCommand(registerInitCommand, ['init']),
    ).rejects.toBe(error);

    expect(mocks.startNewConfigPrompt).toHaveBeenCalledOnce();
    expect(
      mocks.startNewConfigPrompt.mock.invocationCallOrder[0] ?? 0,
    ).toBeLessThan(
      mocks.readWorkspacePackages.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.promptConfig).not.toHaveBeenCalled();
    expect(mocks.writeConfigFile).not.toHaveBeenCalled();
  });

  test('without a terminal, reads nothing and starts no screen', async () => {
    await expect(
      runRegisteredCommand(registerInitCommand, ['init']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.startNewConfigPrompt).not.toHaveBeenCalled();
  });

  test('reports every flag problem at once as option problems', async () => {
    await expect(
      runRegisteredCommand(registerInitCommand, ['init']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerError).toHaveBeenCalledOnce();
    expect(stripAnsi(String(mocks.loggerError.mock.calls[0]?.[0]))).toBe(
      [
        'error  Encountered 2 problem(s) with the command options:',
        '  1. --yes is required when not running interactively',
        '  2. --release-branch is required with --yes: the release branch for the default flow, usually main.',
        '',
      ].join('\n'),
    );
  });

  test('with an existing config, reads nothing', async () => {
    mocks.canPrompt.mockReturnValueOnce(true);
    mocks.fileExists.mockResolvedValueOnce(true);

    await expect(
      runRegisteredCommand(registerInitCommand, ['init']),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.startNewConfigPrompt).not.toHaveBeenCalled();
  });

  test('with --yes, reads the workspace root once and starts no screen', async () => {
    mocks.readWorkspacePackages.mockResolvedValueOnce(PACKAGES_STATE);

    await runRegisteredCommand(registerInitCommand, [
      'init',
      '--yes',
      '--release-branch',
      'main',
    ]);

    expect(mocks.readWorkspacePackages).toHaveBeenCalledExactlyOnceWith('/ws');
    expect(mocks.startNewConfigPrompt).not.toHaveBeenCalled();
    expect(mocks.writeConfigFile).toHaveBeenCalledOnce();
  });

  test('with --yes and an empty --release-branch, reads nothing', async () => {
    await expect(
      runRegisteredCommand(registerInitCommand, [
        'init',
        '--yes',
        '--release-branch',
        ' ',
      ]),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.readWorkspacePackages).not.toHaveBeenCalled();
    expect(mocks.startNewConfigPrompt).not.toHaveBeenCalled();
  });
});
