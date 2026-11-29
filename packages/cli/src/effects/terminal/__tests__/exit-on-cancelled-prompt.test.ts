import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { MockInstance } from 'vitest';
import { exitOnCancelledPrompt } from '../exit-on-cancelled-prompt.js';
import { exitPromptError } from '../../../test-support/exit-prompt-error.js';
import { ProcessExit } from '../../../test-support/process-exit.js';

describe('exitOnCancelledPrompt', () => {
  let exitSpy: MockInstance<typeof process.exit>;
  let stderrSpy: MockInstance<typeof process.stderr.write>;
  let stdoutSpy: MockInstance<typeof process.stdout.write>;

  beforeEach(() => {
    stderrSpy = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    stdoutSpy = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new ProcessExit(code);
    });
  });

  afterEach(() => {
    exitSpy.mockRestore();
    stderrSpy.mockRestore();
    stdoutSpy.mockRestore();
  });

  test('exits 130 with one short line, without a stack trace', () => {
    expect(() => exitOnCancelledPrompt(exitPromptError())).toThrow(
      new ProcessExit(130),
    );

    expect(exitSpy).toHaveBeenCalledExactlyOnceWith(130);
    expect(stderrSpy).toHaveBeenCalledExactlyOnceWith('Cancelled.\n');
    expect(stdoutSpy).not.toHaveBeenCalled();
    expect(stderrSpy.mock.invocationCallOrder[0]).toBeLessThan(
      exitSpy.mock.invocationCallOrder[0] ?? Number.NEGATIVE_INFINITY,
    );
  });

  test('rethrows any other error untouched and does not exit', () => {
    const error = new Error('registry unreachable');

    expect(() => exitOnCancelledPrompt(error)).toThrow(error);

    expect(exitSpy).not.toHaveBeenCalled();
    expect(stderrSpy).not.toHaveBeenCalled();
    expect(stdoutSpy).not.toHaveBeenCalled();
  });

  test('rethrows non-Error values untouched', () => {
    expect(() => exitOnCancelledPrompt('boom')).toThrow('boom');
    expect(exitSpy).not.toHaveBeenCalled();
  });
});
