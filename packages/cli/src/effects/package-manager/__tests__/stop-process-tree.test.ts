import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { stopProcessTree } from '../stop-process-tree.js';

const mocks = vi.hoisted(() => ({
  listProcesses: vi.fn(),
  killProcessTreeOnWindows: vi.fn(),
  signalProcess: vi.fn(),
  isWindowsPlatform: vi.fn(),
}));

vi.mock('../list-processes.js', () => ({
  listProcesses: mocks.listProcesses,
}));
vi.mock('../kill-process-tree-on-windows.js', () => ({
  killProcessTreeOnWindows: mocks.killProcessTreeOnWindows,
}));
vi.mock('../../process/index.js', () => ({
  signalProcess: mocks.signalProcess,
  isWindowsPlatform: mocks.isWindowsPlatform,
}));

const RUNNING = { ppid: 1, zombie: false };

beforeEach(() => {
  vi.useFakeTimers();
  mocks.listProcesses.mockReset();
  mocks.killProcessTreeOnWindows.mockReset().mockResolvedValue(undefined);
  mocks.signalProcess.mockReset();
  mocks.isWindowsPlatform.mockReset().mockReturnValue(false);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('stopProcessTree', () => {
  test('sends SIGTERM to the child and every process below it, and resolves once they are gone', async () => {
    let exited = false;
    const kill = vi.fn(() => {
      exited = true;
    });
    mocks.listProcesses
      .mockResolvedValueOnce(
        new Map([
          [10, RUNNING],
          [11, { ppid: 10, zombie: false }],
          [12, { ppid: 11, zombie: false }],
          [99, RUNNING],
        ]),
      )
      .mockResolvedValueOnce(new Map([[99, RUNNING]]));

    const stopped = stopProcessTree({ pid: 10, hasExited: () => exited, kill });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(kill.mock.calls).toEqual([['SIGTERM']]);
    expect(mocks.signalProcess.mock.calls).toEqual([
      [11, 'SIGTERM'],
      [12, 'SIGTERM'],
    ]);
  });

  test('signals a process that appears below the tree after the first look', async () => {
    mocks.listProcesses
      .mockResolvedValueOnce(
        new Map([
          [10, RUNNING],
          [11, { ppid: 10, zombie: false }],
        ]),
      )
      .mockResolvedValueOnce(
        new Map([
          [11, { ppid: 10, zombie: false }],
          [13, { ppid: 11, zombie: false }],
        ]),
      )
      .mockResolvedValueOnce(new Map([[99, RUNNING]]));

    const stopped = stopProcessTree({
      pid: 10,
      hasExited: () => true,
      kill: vi.fn(),
    });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(mocks.signalProcess.mock.calls).toEqual([
      [11, 'SIGTERM'],
      [13, 'SIGTERM'],
    ]);
  });

  test('keeps waiting for a process that was reparented when its parent died', async () => {
    mocks.listProcesses
      .mockResolvedValueOnce(
        new Map([
          [10, RUNNING],
          [11, { ppid: 10, zombie: false }],
        ]),
      )
      .mockResolvedValueOnce(new Map([[11, RUNNING]]))
      .mockResolvedValueOnce(new Map([[99, RUNNING]]));

    const stopped = stopProcessTree({
      pid: 10,
      hasExited: () => true,
      kill: vi.fn(),
    });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(mocks.listProcesses).toHaveBeenCalledTimes(3);
  });

  test('counts a zombie as gone', async () => {
    mocks.listProcesses
      .mockResolvedValueOnce(
        new Map([
          [10, RUNNING],
          [11, { ppid: 10, zombie: false }],
        ]),
      )
      .mockResolvedValueOnce(new Map([[11, { ppid: 10, zombie: true }]]));

    const stopped = stopProcessTree({
      pid: 10,
      hasExited: () => true,
      kill: vi.fn(),
    });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(mocks.listProcesses).toHaveBeenCalledTimes(2);
  });

  test('assumes what was running still is when a later listing cannot be read', async () => {
    mocks.listProcesses
      .mockResolvedValueOnce(
        new Map([
          [10, RUNNING],
          [11, { ppid: 10, zombie: false }],
        ]),
      )
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(new Map([[99, RUNNING]]));

    const stopped = stopProcessTree({
      pid: 10,
      hasExited: () => true,
      kill: vi.fn(),
    });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(mocks.listProcesses).toHaveBeenCalledTimes(3);
  });

  test('sends SIGKILL to whatever survives SIGTERM for five seconds', async () => {
    let exited = false;
    let descendantKilled = false;
    const kill = vi.fn((signal: NodeJS.Signals) => {
      if (signal === 'SIGKILL') exited = true;
    });
    mocks.signalProcess.mockImplementation(
      (_pid: number, signal: NodeJS.Signals) => {
        if (signal === 'SIGKILL') descendantKilled = true;
      },
    );
    mocks.listProcesses.mockImplementation(() =>
      Promise.resolve(
        descendantKilled
          ? new Map([[99, RUNNING]])
          : new Map([
              [10, RUNNING],
              [11, { ppid: 10, zombie: false }],
            ]),
      ),
    );
    const started = Date.now();

    const stopped = stopProcessTree({ pid: 10, hasExited: () => exited, kill });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(kill.mock.calls).toEqual([['SIGTERM'], ['SIGKILL']]);
    expect(mocks.signalProcess.mock.calls).toEqual([
      [11, 'SIGTERM'],
      [11, 'SIGKILL'],
    ]);
    expect(Date.now() - started).toBe(5_050);
  });

  test('gives up ten seconds in and names the child and the processes still running', async () => {
    mocks.listProcesses.mockResolvedValue(
      new Map([
        [10, RUNNING],
        [11, { ppid: 10, zombie: false }],
      ]),
    );
    const started = Date.now();

    const stopped = stopProcessTree({
      pid: 10,
      hasExited: () => false,
      kill: vi.fn(),
    });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([10, 11]);
    expect(Date.now() - started).toBe(10_000);
  });

  test('stops only the child when no process listing can be read', async () => {
    let exited = false;
    const kill = vi.fn(() => {
      exited = true;
    });
    mocks.listProcesses.mockResolvedValue(undefined);

    const stopped = stopProcessTree({ pid: 10, hasExited: () => exited, kill });
    await vi.runAllTimersAsync();

    await expect(stopped).resolves.toEqual([]);
    expect(kill.mock.calls).toEqual([['SIGTERM']]);
    expect(mocks.signalProcess).not.toHaveBeenCalled();
  });

  describe('on Windows', () => {
    test('kills the tree with taskkill and resolves once the child has exited', async () => {
      let exited = false;
      mocks.isWindowsPlatform.mockReturnValue(true);
      mocks.killProcessTreeOnWindows.mockImplementation(() => {
        exited = true;
        return Promise.resolve();
      });
      const kill = vi.fn();

      const stopped = stopProcessTree({
        pid: 10,
        hasExited: () => exited,
        kill,
      });
      await vi.runAllTimersAsync();

      await expect(stopped).resolves.toEqual([]);
      expect(mocks.killProcessTreeOnWindows.mock.calls).toEqual([[10]]);
      expect(kill).not.toHaveBeenCalled();
      expect(mocks.listProcesses).not.toHaveBeenCalled();
    });

    test('names the child when it has not exited ten seconds in', async () => {
      mocks.isWindowsPlatform.mockReturnValue(true);
      const started = Date.now();

      const stopped = stopProcessTree({
        pid: 10,
        hasExited: () => false,
        kill: vi.fn(),
      });
      await vi.runAllTimersAsync();

      await expect(stopped).resolves.toEqual([10]);
      expect(Date.now() - started).toBe(10_000);
    });
  });
});
