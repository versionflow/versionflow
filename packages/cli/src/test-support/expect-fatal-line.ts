import { expect } from 'vitest';
import type { Mock } from 'vitest';

import { stripAnsi } from './strip-ansi.js';

/**
 * Asserts that a command logged exactly this one error line (colour aside),
 * then exited 1.
 */
export function expectFatalLine(
  mocks: { loggerError: Mock; exitProcess: Mock },
  line: string,
): void {
  expect(mocks.loggerError).toHaveBeenCalledOnce();
  expect(stripAnsi(String(mocks.loggerError.mock.calls[0]?.[0]))).toBe(
    stripAnsi(line),
  );
  expect(mocks.exitProcess).toHaveBeenCalledOnce();
  expect(mocks.exitProcess).toHaveBeenCalledWith(1);
  expect(mocks.loggerError.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.exitProcess.mock.invocationCallOrder[0] ?? 0,
  );
}
