import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';

import { runCommand } from '../run-command.js';
import type { stopProcessTree } from '../stop-process-tree.js';

const mocks = vi.hoisted(() => ({
  stopProcessTree: vi.fn<typeof stopProcessTree>(),
}));

vi.mock('../stop-process-tree.js', () => ({
  stopProcessTree: mocks.stopProcessTree,
}));

const RUN_UNTIL_KILLED = 'setInterval(() => {}, 1000);';

beforeEach(() => {
  mocks.stopProcessTree.mockReset();
});

describe('runCommand', () => {
  test('captures stdout and a zero exit code', async () => {
    const result = await runCommand('node', [
      '-e',
      'process.stdout.write("hello")',
    ]);

    expect(result.stdout).toBe('hello');
    expect(result.exitCode).toBe(0);
  });

  test('captures stderr and a non-zero exit code without throwing', async () => {
    const result = await runCommand('node', [
      '-e',
      'process.stderr.write("boom"); process.exit(3)',
    ]);

    expect(result.stderr).toBe('boom');
    expect(result.exitCode).toBe(3);
  });

  test('reports a child killed by a signal as a failure with no exit code, naming the signal', async () => {
    const result = await runCommand('node', [
      '-e',
      'process.stdout.write("partial"); process.kill(process.pid, "SIGKILL")',
    ]);

    expect(result).toEqual({
      stdout: 'partial',
      stderr: '',
      exitCode: null,
      signal: 'SIGKILL',
    });
  });

  test('layers extra env over the inherited environment', async () => {
    const result = await runCommand(
      'node',
      [
        '-e',
        'process.stdout.write(`${process.env.VF_EXTRA}:${String(Boolean(process.env.PATH))}`)',
      ],
      { env: { VF_EXTRA: 'set' } },
    );

    expect(result.stdout).toBe('set:true');
  });

  test('reads the environment when it spawns', async () => {
    const script =
      'process.stdout.write(`${process.env.VF_RUN_COMMAND_LATE}:${process.env.VF_OTHER}`)';
    process.env['VF_RUN_COMMAND_LATE'] = 'late';
    try {
      const plain = await runCommand('node', ['-e', script]);
      expect(plain.stdout).toBe('late:undefined');

      const layered = await runCommand('node', ['-e', script], {
        env: { VF_OTHER: 'x' },
      });
      expect(layered.stdout).toBe('late:x');
    } finally {
      delete process.env['VF_RUN_COMMAND_LATE'];
    }
  });

  test('rejects when the binary does not exist', async () => {
    await expect(
      runCommand('this-binary-does-not-exist-xyz', []),
    ).rejects.toBeInstanceOf(Error);
  });

  describe('with an abort signal', () => {
    test('an abort hands the child to stopProcessTree and settles with the signal that ended it', async () => {
      mocks.stopProcessTree.mockImplementation((child) => {
        child.kill('SIGTERM');
        return Promise.resolve([]);
      });
      const controller = new AbortController();
      const result = runCommand('node', ['-e', RUN_UNTIL_KILLED], {
        abortSignal: controller.signal,
      });

      controller.abort('SIGINT');

      await expect(result).resolves.toEqual({
        stdout: '',
        stderr: '',
        exitCode: null,
        signal: 'SIGTERM',
      });
      expect(mocks.stopProcessTree).toHaveBeenCalledTimes(1);
      const [child] = mocks.stopProcessTree.mock.calls[0] ?? [];
      expect(child?.pid).toBeGreaterThan(0);
      expect(child?.hasExited()).toBe(true);
    });

    test('settles only once stopProcessTree has, even after the child exited', async () => {
      const stop = Promise.withResolvers<number[]>();
      mocks.stopProcessTree.mockImplementation((child) => {
        child.kill('SIGKILL');
        return stop.promise;
      });
      const controller = new AbortController();
      const settled = vi.fn();
      const result = runCommand('node', ['-e', RUN_UNTIL_KILLED], {
        abortSignal: controller.signal,
      });
      void result.then(settled);

      controller.abort('SIGTERM');
      await vi.waitFor(() => {
        expect(mocks.stopProcessTree.mock.calls[0]?.[0].hasExited()).toBe(true);
      });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(settled).not.toHaveBeenCalled();

      stop.resolve([]);

      await expect(result).resolves.toMatchObject({ signal: 'SIGKILL' });
    });

    test('rejects, naming the processes stopProcessTree could not stop', async () => {
      mocks.stopProcessTree.mockImplementation((child) => {
        child.kill('SIGKILL');
        return Promise.resolve([4242, 4243]);
      });
      const controller = new AbortController();
      const result = runCommand('node', ['-e', RUN_UNTIL_KILLED], {
        abortSignal: controller.signal,
      });

      controller.abort('SIGTERM');

      await expect(result).rejects.toMatchObject({
        name: 'ProcessesStillRunningError',
        message:
          'node was stopped, but these processes it started are still running: 4242, 4243.',
      });
    });

    test('rejects without spawning when already aborted', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'run-command-'));
      onTestFinished(() => {
        rmSync(dir, { recursive: true, force: true });
      });
      const marker = join(dir, 'ran');
      const controller = new AbortController();
      controller.abort('SIGINT');

      await expect(
        runCommand(
          'node',
          [
            '-e',
            `require('node:fs').writeFileSync(${JSON.stringify(marker)}, '')`,
          ],
          { abortSignal: controller.signal },
        ),
      ).rejects.toThrow('node was not started: the run was stopped.');
      expect(existsSync(marker)).toBe(false);
      expect(mocks.stopProcessTree).not.toHaveBeenCalled();
    });

    test('an abort after the child exited changes nothing', async () => {
      const controller = new AbortController();
      const result = await runCommand('node', ['-e', 'process.exit(4)'], {
        abortSignal: controller.signal,
      });
      controller.abort('SIGINT');

      expect(result.exitCode).toBe(4);
      expect(mocks.stopProcessTree).not.toHaveBeenCalled();
    });
  });
});
