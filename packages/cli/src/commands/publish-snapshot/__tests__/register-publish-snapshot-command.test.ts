import { beforeEach, describe, expect, test, vi } from 'vitest';

import { formatFatalMessage } from '../../../domain/formatting/index.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { registerPublishSnapshotCommand } from '../register-publish-snapshot-command.js';
import type * as ProcessModule from '../../../effects/process/index.js';
import type * as PublishRunModule from '../../../workflows/publish-run/index.js';
import type * as TerminalModule from '../../../effects/terminal/index.js';
import { runRegisteredCommand } from '../../../test-support/run-registered-command.js';

const mocks = vi.hoisted(() => ({
  completePublishRun: vi.fn<typeof PublishRunModule.completePublishRun>(),
  runPublishSnapshot: vi.fn(),
  getWorkspaceRoot: vi.fn(() => '/ws'),
  loggerInfo: vi.fn(),
  loggerError: vi.fn(),
  exitProcess: vi.fn((code: number): never => {
    throw new Error(`exit-process: ${String(code)}`);
  }),
}));

vi.mock('../../../workflows/publish-run/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof PublishRunModule>()),
  completePublishRun: mocks.completePublishRun,
}));
vi.mock('../run-publish-snapshot.js', () => ({
  runPublishSnapshot: mocks.runPublishSnapshot,
}));
vi.mock('../../../effects/terminal/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof TerminalModule>()),
  logger: { info: mocks.loggerInfo, error: mocks.loggerError },
}));
vi.mock('../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  exitProcess: mocks.exitProcess,
  getWorkspaceRoot: mocks.getWorkspaceRoot,
}));

describe('publish-snapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('hands the run and its options to completePublishRun', async () => {
    mocks.completePublishRun.mockResolvedValueOnce({ hasFailures: false });

    await runRegisteredCommand(registerPublishSnapshotCommand, [
      'publish-snapshot',
      '--packages',
      'a,b',
      '--registry',
      'http://reg.test/',
      '--tag',
      'canary',
      '--dry-run',
      '--report-file',
      'r.json',
    ]);

    expect(mocks.completePublishRun).toHaveBeenCalledOnce();
    expect(mocks.completePublishRun).toHaveBeenCalledWith(
      expect.objectContaining({
        failurePrefix: 'Snapshot publish failed',
        dryRun: true,
        reportFile: 'r.json',
        getWorkspaceRoot: mocks.getWorkspaceRoot,
      }),
    );

    const [{ run }] = mocks.completePublishRun.mock.calls[0] as [
      { run: () => Promise<unknown> },
    ];
    await run();

    expect(mocks.runPublishSnapshot).toHaveBeenCalledWith(
      {
        packages: ['a', 'b'],
        registry: 'http://reg.test/',
        tag: 'canary',
        dryRun: true,
        reportFile: 'r.json',
      },
      true,
    );
  });

  test.each([
    { args: ['publish-snapshot', '--dry-run'], interactive: true },
    {
      args: ['--no-interactive', 'publish-snapshot', '--dry-run'],
      interactive: false,
    },
    {
      args: ['publish-snapshot', '--no-interactive', '--dry-run'],
      interactive: false,
    },
  ])(
    '$args passes $interactive to runPublishSnapshot',
    async ({ args, interactive }) => {
      mocks.completePublishRun.mockResolvedValueOnce({ hasFailures: false });
      await runRegisteredCommand(registerPublishSnapshotCommand, args);

      await mocks.completePublishRun.mock.calls[0]?.[0].run();
      expect(mocks.runPublishSnapshot).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        interactive,
      );
    },
  );

  test('a problem is the fatal error, and nothing else runs', async () => {
    mocks.completePublishRun.mockResolvedValueOnce({
      problem: { message: 'm' },
    });

    await expect(
      runRegisteredCommand(registerPublishSnapshotCommand, [
        'publish-snapshot',
        '--dry-run',
      ]),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerError).toHaveBeenCalledOnce();
    expect(mocks.loggerError).toHaveBeenCalledWith(formatFatalMessage('m'));
    expect(mocks.exitProcess).toHaveBeenCalledOnce();
    expect(mocks.exitProcess).toHaveBeenCalledWith(1);
    expect(mocks.loggerError.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.exitProcess.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.loggerInfo).not.toHaveBeenCalled();
  });

  test('a report that could not be written is the fatal error, with its path relative to the workspace root', async () => {
    mocks.completePublishRun.mockResolvedValueOnce({
      reportWriteFailure: {
        reportFilePath: '/ws/out/report.json',
        reason: 'EACCES: permission denied',
      },
    });

    await expect(
      runRegisteredCommand(registerPublishSnapshotCommand, [
        'publish-snapshot',
        '--dry-run',
      ]),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerError).toHaveBeenCalledOnce();
    expect(stripAnsi(String(mocks.loggerError.mock.calls[0]?.[0]))).toBe(
      'error  Could not write the publish report to out/report.json: EACCES: permission denied',
    );
    expect(mocks.exitProcess).toHaveBeenCalledExactlyOnceWith(1);
  });

  test('failures exit 1 after the run completed, with no output', async () => {
    mocks.completePublishRun.mockResolvedValueOnce({ hasFailures: true });

    await expect(
      runRegisteredCommand(registerPublishSnapshotCommand, [
        'publish-snapshot',
        '--dry-run',
      ]),
    ).rejects.toThrow('exit-process: 1');

    expect(mocks.loggerInfo).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).toHaveBeenCalledOnce();
    expect(mocks.completePublishRun.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.exitProcess.mock.invocationCallOrder[0] ?? 0,
    );
  });

  test('no failures: neither exits', async () => {
    mocks.completePublishRun.mockResolvedValueOnce({ hasFailures: false });

    await expect(
      runRegisteredCommand(registerPublishSnapshotCommand, [
        'publish-snapshot',
        '--dry-run',
      ]),
    ).resolves.toBeDefined();

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
  });

  test('lets Ctrl-C at a prompt through to the entry point', async () => {
    const cancelled = Object.assign(new Error('closed'), {
      name: 'ExitPromptError',
    });
    mocks.completePublishRun.mockRejectedValueOnce(cancelled);

    await expect(
      runRegisteredCommand(registerPublishSnapshotCommand, [
        'publish-snapshot',
        '--dry-run',
      ]),
    ).rejects.toBe(cancelled);

    expect(mocks.loggerError).not.toHaveBeenCalled();
    expect(mocks.exitProcess).not.toHaveBeenCalled();
  });
});
